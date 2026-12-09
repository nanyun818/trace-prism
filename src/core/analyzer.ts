import type {
  DiagnosticFinding,
  ModelPricing,
  SessionAnalysis,
  ToolSummary,
  TraceSession,
  TurnMetric,
} from "./types";
import {
  calculateCacheSavingsUsd,
  calculateTokenCostUsd,
  formatDuration,
  formatTokens,
  formatUsd,
} from "./pricing";
import { redactSession, scanSessionRedactions } from "./redactor";

const READ_TOOLS = new Set(["read", "read_file", "view_file", "cat", "get_file"]);
const WRITE_TOOLS = new Set([
  "edit",
  "edit_file",
  "write",
  "write_file",
  "replace_file_content",
  "patch",
  "apply_patch",
]);

function normalizeToolKey(name: string | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

export function analyzeSession(session: TraceSession, pricing: ModelPricing): SessionAnalysis {
  const spans = session.spans;
  const turnMap = new Map<number, TurnMetric>();
  const toolMap = new Map<string, ToolSummary>();

  let maxEndMs = 0;
  let totalToolCalls = 0;
  let totalErrors = 0;
  let peakContextTokens = 0;
  let totalInputTokens = 0;
  let totalCachedTokens = 0;
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;
  let estimatedCostUsd = 0;
  let cacheSavingsUsd = 0;

  for (const span of spans) {
    maxEndMs = Math.max(maxEndMs, span.startMs + span.durationMs);
    peakContextTokens = Math.max(peakContextTokens, span.contextSizeAfter);

    const spanCost = calculateTokenCostUsd(span.tokens, pricing);
    const spanSavings = calculateCacheSavingsUsd(span.tokens, pricing);
    estimatedCostUsd += spanCost;
    cacheSavingsUsd += spanSavings;

    totalInputTokens += span.tokens.inputTokens;
    totalCachedTokens += span.tokens.cachedInputTokens;
    totalOutputTokens += span.tokens.outputTokens;
    totalThinkingTokens += span.tokens.thinkingTokens;

    const isTool = span.kind === "tool_call" || span.kind === "tool_error";
    if (isTool) totalToolCalls += 1;
    if (span.status === "error" || span.kind === "tool_error") totalErrors += 1;

    const existingTurn = turnMap.get(span.turnIndex) ?? {
      turnIndex: span.turnIndex,
      label: `T${span.turnIndex}`,
      inputTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      contextSize: 0,
      durationMs: 0,
      costUsd: 0,
      toolCalls: 0,
      errors: 0,
      cacheHitRatio: 0,
    };

    existingTurn.inputTokens += span.tokens.inputTokens;
    existingTurn.cachedTokens += span.tokens.cachedInputTokens;
    existingTurn.outputTokens += span.tokens.outputTokens;
    existingTurn.thinkingTokens += span.tokens.thinkingTokens;
    existingTurn.contextSize = Math.max(existingTurn.contextSize, span.contextSizeAfter);
    existingTurn.durationMs += span.durationMs;
    existingTurn.costUsd += spanCost;
    if (isTool) existingTurn.toolCalls += 1;
    if (span.status === "error" || span.kind === "tool_error") existingTurn.errors += 1;
    turnMap.set(span.turnIndex, existingTurn);

    if (isTool) {
      const tName = span.toolName ?? span.name;
      const toolEntry = toolMap.get(tName) ?? {
        toolName: tName,
        calls: 0,
        errors: 0,
        totalMs: 0,
        avgMs: 0,
        totalOutputTokens: 0,
      };
      toolEntry.calls += 1;
      if (span.status === "error" || span.kind === "tool_error") toolEntry.errors += 1;
      toolEntry.totalMs += span.durationMs;
      toolEntry.avgMs = toolEntry.totalMs / toolEntry.calls;
      toolEntry.totalOutputTokens += span.tokens.outputTokens;
      toolMap.set(tName, toolEntry);
    }
  }

  const turns = Array.from(turnMap.values())
    .sort((a, b) => a.turnIndex - b.turnIndex)
    .map((t) => ({
      ...t,
      cacheHitRatio: t.inputTokens > 0 ? t.cachedTokens / t.inputTokens : 0,
    }));

  const tools = Array.from(toolMap.values()).sort((a, b) => b.totalMs - a.totalMs);
  const diagnostics: DiagnosticFinding[] = [];

  // 1. Detect Redundant File Reads (same file read repeatedly without an intervening write)
  const fileReadsSinceEdit = new Map<string, { spanIds: string[]; turns: number[]; tokens: number; ms: number }>();
  const flushFileReads = (fPath: string) => {
    const info = fileReadsSinceEdit.get(fPath);
    if (!info) return;
    if (info.spanIds.length >= 2) {
      const wastedTokens = Math.round((info.tokens / info.spanIds.length) * (info.spanIds.length - 1));
      const wastedMs = Math.round((info.ms / info.spanIds.length) * (info.spanIds.length - 1));
      diagnostics.push({
        id: `redundant-read-${fPath}-${info.spanIds[0]}`,
        category: "redundant_read",
        severity: info.spanIds.length >= 3 ? "critical" : "warning",
        title: `Redundant File Read (${info.spanIds.length}x): ${fPath.split(/[\\/]/).pop() ?? fPath}`,
        summary: `Agent read \`${fPath}\` ${info.spanIds.length} times without modifying it in between, injecting ~${formatTokens(wastedTokens)} duplicate tokens into context.`,
        recommendation:
          "Cache targeted line ranges or pin file summaries in working memory instead of re-reading full files every turn.",
        wastedTokens,
        wastedMs,
        spanIds: info.spanIds,
        turnRange: [Math.min(...info.turns), Math.max(...info.turns)],
      });
    }
    fileReadsSinceEdit.delete(fPath);
  };

  for (const span of spans) {
    const tKey = normalizeToolKey(span.toolName ?? span.name);
    const fPath = span.filePath;
    if (!fPath) continue;

    if (WRITE_TOOLS.has(tKey)) {
      flushFileReads(fPath);
      continue;
    }

    if (READ_TOOLS.has(tKey)) {
      const bucket = fileReadsSinceEdit.get(fPath) ?? { spanIds: [], turns: [], tokens: 0, ms: 0 };
      bucket.spanIds.push(span.id);
      bucket.turns.push(span.turnIndex);
      bucket.tokens += span.tokens.outputTokens;
      bucket.ms += span.durationMs;
      fileReadsSinceEdit.set(fPath, bucket);
    }
  }

  for (const fPath of Array.from(fileReadsSinceEdit.keys())) {
    flushFileReads(fPath);
  }

  // 2. Detect Retry / Thrashing Loops (2+ consecutive errors or 3+ identical tool signatures)
  let streakIds: string[] = [];
  let streakTurns: number[] = [];
  let streakKey = "";
  let streakTokens = 0;
  let streakMs = 0;

  const flushStreak = () => {
    if (streakIds.length >= 2) {
      diagnostics.push({
        id: `retry-loop-${streakIds[0]}`,
        category: "retry_loop",
        severity: streakIds.length >= 3 ? "critical" : "warning",
        title: `Tool Retry Loop (${streakIds.length} consecutive failures)`,
        summary: `Repeated failing invocation on \`${streakKey}\` burned ${formatDuration(streakMs)} and ${formatTokens(streakTokens)} output tokens before recovering.`,
        recommendation:
          "Inspect stderr/exit status on first failure and pivot strategy or narrow command scope instead of repeating the same call.",
        wastedTokens: streakTokens,
        wastedMs: streakMs,
        spanIds: [...streakIds],
        turnRange: [Math.min(...streakTurns), Math.max(...streakTurns)],
      });
    }
    streakIds = [];
    streakTurns = [];
    streakKey = "";
    streakTokens = 0;
    streakMs = 0;
  };

  for (const span of spans) {
    if (span.kind === "tool_error" || span.status === "error") {
      const sig = `${span.toolName ?? span.name}${span.command ? ` (${span.command.slice(0, 42)})` : ""}`;
      if (streakKey === "" || streakKey === sig || span.toolName === streakKey.split(" ")[0]) {
        streakKey = streakKey || sig;
        streakIds.push(span.id);
        streakTurns.push(span.turnIndex);
        streakTokens += span.tokens.outputTokens;
        streakMs += span.durationMs;
      } else {
        flushStreak();
        streakKey = sig;
        streakIds.push(span.id);
        streakTurns.push(span.turnIndex);
        streakTokens += span.tokens.outputTokens;
        streakMs += span.durationMs;
      }
    } else if (span.kind === "tool_call") {
      flushStreak();
    }
  }
  flushStreak();

  // 3. Detect Context Bloat Spikes (single tool output injecting >= 6,000 tokens)
  for (const span of spans) {
    if ((span.kind === "tool_call" || span.kind === "tool_error") && span.tokens.outputTokens >= 6_000) {
      diagnostics.push({
        id: `bloat-spike-${span.id}`,
        category: "bloat_spike",
        severity: span.tokens.outputTokens >= 12_000 ? "critical" : "warning",
        title: `Context Bloat Spike (+${formatTokens(span.tokens.outputTokens)} tokens)`,
        summary: `Tool \`${span.toolName ?? span.name}\` dumped ${formatTokens(span.tokens.outputTokens)} tokens in Turn ${span.turnIndex}, inflating every subsequent prompt.`,
        recommendation:
          "Pipe verbose CLI/log outputs through `head`, `jq`, or structured filters before returning payloads into the LLM context window.",
        wastedTokens: Math.round(span.tokens.outputTokens * 0.7),
        wastedMs: 0,
        spanIds: [span.id],
        turnRange: [span.turnIndex, span.turnIndex],
      });
    }
  }

  // 4. Detect Prompt Cache Hit Drops (turn-over-turn cache hit ratio drop > 35% across LLM turns)
  const llmTurns = turns.filter((t) => t.inputTokens >= 10_000);
  for (let i = 1; i < llmTurns.length; i++) {
    const prev = llmTurns[i - 1];
    const curr = llmTurns[i];
    const drop = prev.cacheHitRatio - curr.cacheHitRatio;
    if (drop >= 0.35) {
      const lostCached = Math.round(curr.inputTokens * drop);
      diagnostics.push({
        id: `cache-drop-t${curr.turnIndex}`,
        category: "cache_drop",
        severity: "warning",
        title: `Prompt Cache Invalidation at Turn ${curr.turnIndex}`,
        summary: `Cache hit rate plunged from ${(prev.cacheHitRatio * 100).toFixed(0)}% (T${prev.turnIndex}) to ${(curr.cacheHitRatio * 100).toFixed(0)}% (T${curr.turnIndex}), forcing ~${formatTokens(lostCached)} uncached input tokens.`,
        recommendation:
          "Keep system prompts and tool definitions stable across turns and avoid mutating early conversation prefixes.",
        wastedTokens: lostCached,
        wastedMs: 0,
        spanIds: spans.filter((s) => s.turnIndex === curr.turnIndex).map((s) => s.id),
        turnRange: [curr.turnIndex, curr.turnIndex],
      });
    }
  }

  // 5. Latency Outliers (spans slower than 2.5x median and > 4,500ms)
  const durations = spans.map((s) => s.durationMs).sort((a, b) => a - b);
  const medianMs = durations.length > 0 ? durations[Math.floor(durations.length / 2)] : 0;
  const outlierSpans = spans.filter((s) => s.durationMs >= Math.max(4_500, medianMs * 2.5));
  if (outlierSpans.length > 0) {
    const slowest = outlierSpans.reduce((a, b) => (b.durationMs > a.durationMs ? b : a));
    diagnostics.push({
      id: `latency-outlier-${slowest.id}`,
      category: "latency_outlier",
      severity: "info",
      title: `Slowest Span Outlier: ${slowest.name} (${formatDuration(slowest.durationMs)})`,
      summary: `${outlierSpans.length} span(s) exceeded 2.5x the session median latency (${formatDuration(medianMs)}). Peak stall occurred in Turn ${slowest.turnIndex}.`,
      recommendation:
        "Parallelize independent read/search calls and add explicit command timeouts for long-running test or build steps.",
      wastedTokens: 0,
      wastedMs: Math.max(0, slowest.durationMs - medianMs),
      spanIds: outlierSpans.map((s) => s.id),
      turnRange: [
        Math.min(...outlierSpans.map((s) => s.turnIndex)),
        Math.max(...outlierSpans.map((s) => s.turnIndex)),
      ],
    });
  }

  // 6. Secret & PII Exposure Radar
  const redactions = scanSessionRedactions(session);
  if (redactions.length > 0) {
    const uniqueLabels = Array.from(new Set(redactions.map((r) => r.label)));
    const affectedSpanIds = Array.from(new Set(redactions.map((r) => r.spanId)));
    const affectedTurns = spans
      .filter((s) => affectedSpanIds.includes(s.id))
      .map((s) => s.turnIndex);
    diagnostics.push({
      id: "secret-exposure-alert",
      category: "secret_exposure",
      severity: "critical",
      title: `Sensitive Data Detected (${redactions.reduce((a, b) => a + b.count, 0)} match${redactions.length > 1 ? "es" : ""})`,
      summary: `Found ${uniqueLabels.join(", ")} inside trace payloads. Enable Privacy Redaction before sharing logs externally.`,
      recommendation:
        "Use Trace Prism's one-click Redacted Export (Markdown or sanitized JSONL) before pasting traces into GitHub issues or Slack.",
      wastedTokens: 0,
      wastedMs: 0,
      spanIds: affectedSpanIds,
      turnRange: affectedTurns.length
        ? [Math.min(...affectedTurns), Math.max(...affectedTurns)]
        : [1, 1],
    });
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  diagnostics.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const wastedTokensEstimate = diagnostics.reduce((acc, d) => acc + d.wastedTokens, 0);
  const cacheHitRatio = totalInputTokens > 0 ? totalCachedTokens / totalInputTokens : 0;
  const contextLimit = session.contextLimit || pricing.contextLimit;
  const contextUtilizationPct = Math.min(100, (peakContextTokens / contextLimit) * 100);

  // Efficiency Score (0 - 100)
  let score = 100;
  for (const finding of diagnostics) {
    if (finding.category === "secret_exposure") {
      score -= 8;
    } else if (finding.severity === "critical") {
      score -= 14;
    } else if (finding.severity === "warning") {
      score -= 7;
    } else {
      score -= 3;
    }
  }
  if (contextUtilizationPct > 75) score -= 8;
  if (cacheHitRatio >= 0.7) score += 4;
  const efficiencyScore = Math.max(12, Math.min(100, Math.round(score)));

  return {
    totalDurationMs: maxEndMs,
    totalSpans: spans.length,
    totalTurns: turns.length,
    totalToolCalls,
    totalErrors,
    peakContextTokens,
    contextUtilizationPct,
    totalInputTokens,
    totalCachedTokens,
    totalOutputTokens,
    totalThinkingTokens,
    cacheHitRatio,
    estimatedCostUsd,
    cacheSavingsUsd,
    wastedTokensEstimate,
    efficiencyScore,
    turns,
    tools,
    diagnostics,
    redactions,
  };
}

export function buildMarkdownIncidentReport(
  session: TraceSession,
  analysis: SessionAnalysis,
  pricing: ModelPricing,
): string {
  const safeSession = redactSession(session);
  const lines: string[] = [
    `# Trace Prism Report — ${safeSession.title}`,
    "",
    `- **Model**: \`${safeSession.model}\` (Pricing Profile: ${pricing.label})`,
    `- **Source Format**: \`${safeSession.sourceFormat}\``,
    `- **Efficiency Score**: **${analysis.efficiencyScore}/100**`,
    `- **Total Duration**: ${formatDuration(analysis.totalDurationMs)} across ${analysis.totalTurns} turns (${analysis.totalToolCalls} tool calls, ${analysis.totalErrors} errors)`,
    `- **Peak Context**: ${formatTokens(analysis.peakContextTokens)} / ${formatTokens(pricing.contextLimit)} (${analysis.contextUtilizationPct.toFixed(1)}%)`,
    `- **Estimated Cost**: ${formatUsd(analysis.estimatedCostUsd)} (Cache Hit Ratio: ${(analysis.cacheHitRatio * 100).toFixed(1)}%, Saved ${formatUsd(analysis.cacheSavingsUsd)})`,
    `- **Privacy Redaction**: ${analysis.redactions.length > 0 ? `Sanitized ${analysis.redactions.reduce((a, r) => a + r.count, 0)} sensitive token(s)` : "Clean (no secrets detected)"}`,
    "",
    "## Diagnostics & Optimization Findings",
    "",
  ];

  if (analysis.diagnostics.length === 0) {
    lines.push("No anomalies detected. This agent session ran cleanly.");
  } else {
    for (const d of analysis.diagnostics) {
      lines.push(`### [${d.severity.toUpperCase()}] ${d.title}`);
      lines.push(`- ${d.summary}`);
      lines.push(`- **Recommendation**: ${d.recommendation}`);
      lines.push("");
    }
  }

  lines.push("## Tool Call Breakdown", "");
  lines.push("| Tool | Calls | Errors | Total Time | Avg Time | Output Tokens |");
  lines.push("| :--- | :---: | :---: | :---: | :---: | :---: |");
  for (const t of analysis.tools) {
    lines.push(
      `| \`${t.toolName}\` | ${t.calls} | ${t.errors} | ${formatDuration(t.totalMs)} | ${formatDuration(t.avgMs)} | ${formatTokens(t.totalOutputTokens)} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
