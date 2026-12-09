import { z } from "zod";
import type { SpanKind, SpanStatus, TraceFormat, TraceSession, TraceSpan } from "./types";
import { resolveModelPricing } from "./pricing";

const LooseRecordSchema = z.record(z.unknown());

const StructuredSpanSchema = z.object({
  id: z.string().optional(),
  turn: z.number().int().nonnegative().optional(),
  turnIndex: z.number().int().nonnegative().optional(),
  kind: z
    .enum(["llm_turn", "thinking", "tool_call", "tool_error", "user_prompt", "compaction"])
    .optional(),
  type: z.string().optional(),
  role: z.string().optional(),
  name: z.string().optional(),
  tool: z.string().optional(),
  tool_name: z.string().optional(),
  toolName: z.string().optional(),
  file_path: z.string().optional(),
  filePath: z.string().optional(),
  command: z.string().optional(),
  status: z.string().optional(),
  is_error: z.boolean().optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  startMs: z.number().optional(),
  durationMs: z.number().optional(),
  duration_ms: z.number().optional(),
  latency_ms: z.number().optional(),
  model: z.string().optional(),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
  arguments: z.unknown().optional(),
  content: z.unknown().optional(),
  text: z.string().optional(),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      prompt_tokens: z.number().optional(),
      inputTokens: z.number().optional(),
      cached_input_tokens: z.number().optional(),
      cache_read_input_tokens: z.number().optional(),
      cachedInputTokens: z.number().optional(),
      output_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
      outputTokens: z.number().optional(),
      thinking_tokens: z.number().optional(),
      reasoning_tokens: z.number().optional(),
      thinkingTokens: z.number().optional(),
    })
    .passthrough()
    .optional(),
  message: z.record(z.unknown()).optional(),
});

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function stringifyPreview(value: unknown, maxLen = 4000): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") {
    return value.length > maxLen ? `${value.slice(0, maxLen)}… [truncated]` : value;
  }
  try {
    const serialized = JSON.stringify(value, null, 2);
    return serialized.length > maxLen ? `${serialized.slice(0, maxLen)}… [truncated]` : serialized;
  } catch {
    return String(value);
  }
}

function parseTimestampMs(raw: string | number | undefined): number | undefined {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 10_000_000_000 ? raw * 1000 : raw;
  }
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return undefined;
}

function extractFilePath(obj: unknown): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const rec = obj as Record<string, unknown>;
  for (const key of ["file_path", "filePath", "path", "target_file", "filename"]) {
    const val = rec[key];
    if (typeof val === "string" && val.trim().length > 0) return val.trim();
  }
  return undefined;
}

function extractCommand(obj: unknown): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const rec = obj as Record<string, unknown>;
  for (const key of ["command", "cmd", "script"]) {
    const val = rec[key];
    if (typeof val === "string" && val.trim().length > 0) return val.trim();
  }
  return undefined;
}

function detectFormat(records: Record<string, unknown>[]): TraceFormat {
  for (const rec of records) {
    if (rec.type === "assistant" || rec.type === "user" || typeof rec.sessionId === "string") {
      return "claude-code";
    }
    if (
      rec.type === "response.output_item.done" ||
      rec.type === "function_call" ||
      rec.type === "function_call_output" ||
      typeof rec.call_id === "string"
    ) {
      return "codex-openai";
    }
  }
  return "generic-jsonl";
}

function normalizeUsage(rawUsage: Record<string, unknown> | undefined) {
  if (!rawUsage) {
    return { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, thinkingTokens: 0 };
  }
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  const inputTokens =
    num(rawUsage.input_tokens) ||
    num(rawUsage.prompt_tokens) ||
    num(rawUsage.inputTokens);
  const cachedInputTokens =
    num(rawUsage.cache_read_input_tokens) ||
    num(rawUsage.cached_input_tokens) ||
    num(rawUsage.cachedInputTokens) ||
    num((rawUsage.input_tokens_details as Record<string, unknown> | undefined)?.cached_tokens);
  const outputTokens =
    num(rawUsage.output_tokens) ||
    num(rawUsage.completion_tokens) ||
    num(rawUsage.outputTokens);
  const thinkingTokens =
    num(rawUsage.thinking_tokens) ||
    num(rawUsage.reasoning_tokens) ||
    num(rawUsage.thinkingTokens) ||
    num((rawUsage.output_tokens_details as Record<string, unknown> | undefined)?.reasoning_tokens);
  return {
    inputTokens: Math.max(inputTokens, cachedInputTokens),
    cachedInputTokens,
    outputTokens,
    thinkingTokens,
  };
}

export function parseTraceText(rawText: string, fileName = "uploaded-trace.jsonl"): TraceSession {
  const trimmed = rawText.trim();
  const parseWarnings: string[] = [];
  if (!trimmed) {
    throw new Error("Trace input is empty. Paste valid JSONL or JSON agent logs.");
  }

  let rawRecords: Record<string, unknown>[] = [];
  let sessionMeta: Partial<TraceSession> = {};

  // Support single JSON object (e.g. exported Trace Prism bundle or array of events)
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsedJson = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsedJson)) {
        rawRecords = parsedJson
          .map((item) => LooseRecordSchema.safeParse(item))
          .filter((r) => r.success)
          .map((r) => r.data);
      } else if (parsedJson && typeof parsedJson === "object") {
        const obj = parsedJson as Record<string, unknown>;
        if (Array.isArray(obj.spans)) {
          rawRecords = obj.spans
            .map((item) => LooseRecordSchema.safeParse(item))
            .filter((r) => r.success)
            .map((r) => r.data);
          sessionMeta = {
            title: typeof obj.title === "string" ? obj.title : undefined,
            subtitle: typeof obj.subtitle === "string" ? obj.subtitle : undefined,
            model: typeof obj.model === "string" ? obj.model : undefined,
            createdAt: typeof obj.createdAt === "string" ? obj.createdAt : undefined,
          };
        } else if (Array.isArray(obj.events)) {
          rawRecords = obj.events
            .map((item) => LooseRecordSchema.safeParse(item))
            .filter((r) => r.success)
            .map((r) => r.data);
        } else {
          rawRecords = [obj];
        }
      }
    } catch {
      // Fall through to line-by-line JSONL parsing
    }
  }

  if (rawRecords.length === 0) {
    const lines = trimmed.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const clean = line.trim();
      if (!clean) return;
      try {
        const obj = JSON.parse(clean) as unknown;
        const validated = LooseRecordSchema.safeParse(obj);
        if (validated.success) {
          rawRecords.push(validated.data);
        } else {
          parseWarnings.push(`Line ${idx + 1}: JSON value is not an object; skipped.`);
        }
      } catch {
        parseWarnings.push(`Line ${idx + 1}: Malformed JSON line skipped.`);
      }
    });
  }

  if (rawRecords.length === 0) {
    throw new Error("No valid JSON objects were found in the trace input.");
  }

  const format = detectFormat(rawRecords);
  let detectedModel = sessionMeta.model ?? "claude-sonnet-4";
  const spans: TraceSpan[] = [];
  let cursorMs = 0;
  let baseEpochMs: number | undefined;
  let runningContext = 0;
  let currentTurn = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const raw = rawRecords[i];
    const parsed = StructuredSpanSchema.safeParse(raw);
    const data = parsed.success ? parsed.data : {};

    const msgObj = data.message as Record<string, unknown> | undefined;
    if (typeof data.model === "string") detectedModel = data.model;
    if (typeof msgObj?.model === "string") detectedModel = msgObj.model;

    const tsMs = parseTimestampMs(data.timestamp);
    if (tsMs !== undefined && baseEpochMs === undefined) {
      baseEpochMs = tsMs;
    }

    // Handle Claude Code message records that embed content blocks (thinking, text, tool_use, tool_result)
    if (msgObj && Array.isArray(msgObj.content)) {
      const blocks = msgObj.content as Record<string, unknown>[];
      const msgRole = String(msgObj.role ?? data.type ?? "assistant");
      const usage = normalizeUsage(msgObj.usage as Record<string, unknown> | undefined);

      if (msgRole === "user" && blocks.every((b) => b.type !== "tool_result")) {
        currentTurn += 1;
      } else if (msgRole === "assistant" && currentTurn === 0) {
        currentTurn = 1;
      }

      blocks.forEach((block, bIdx) => {
        const bType = String(block.type ?? "text");
        const startMs =
          tsMs !== undefined && baseEpochMs !== undefined
            ? Math.max(0, tsMs - baseEpochMs + bIdx * 120)
            : cursorMs;

        if (bType === "tool_use") {
          const toolName = String(block.name ?? "tool_call");
          const inputText = stringifyPreview(block.input);
          const durationMs =
            typeof block.duration_ms === "number" ? block.duration_ms : 450 + estimateTokens(inputText) * 2;
          const outTokens = estimateTokens(inputText);
          runningContext += outTokens;
          spans.push({
            id: String(block.id ?? `span-${i}-${bIdx}`),
            turnIndex: Math.max(1, currentTurn),
            kind: "tool_call",
            name: toolName,
            toolName,
            filePath: extractFilePath(block.input),
            command: extractCommand(block.input),
            status: "ok",
            startMs,
            durationMs,
            tokens: {
              inputTokens: 0,
              cachedInputTokens: 0,
              outputTokens: outTokens,
              thinkingTokens: 0,
            },
            contextSizeAfter: runningContext,
            inputPreview: inputText,
            outputPreview: "",
            rawPayload: block,
          });
          cursorMs = Math.max(cursorMs, startMs + durationMs);
        } else if (bType === "tool_result") {
          const resultText = stringifyPreview(block.content);
          const isErr = Boolean(block.is_error) || /error|exception|traceback|exit code [1-9]/i.test(resultText);
          const resultTokens = estimateTokens(resultText);
          runningContext += resultTokens;
          const matchedSpan =
            typeof block.tool_use_id === "string"
              ? spans.find((s) => s.id === block.tool_use_id)
              : undefined;
          if (matchedSpan) {
            matchedSpan.outputPreview = resultText;
            matchedSpan.tokens.outputTokens += resultTokens;
            matchedSpan.contextSizeAfter = runningContext;
            if (isErr) {
              matchedSpan.status = "error";
              matchedSpan.kind = "tool_error";
            }
          } else {
            const durationMs = 280;
            spans.push({
              id: `span-${i}-${bIdx}`,
              turnIndex: Math.max(1, currentTurn),
              kind: isErr ? "tool_error" : "tool_call",
              name: "tool_result",
              toolName: "tool_result",
              status: isErr ? "error" : "ok",
              startMs,
              durationMs,
              tokens: {
                inputTokens: 0,
                cachedInputTokens: 0,
                outputTokens: resultTokens,
                thinkingTokens: 0,
              },
              contextSizeAfter: runningContext,
              inputPreview: "",
              outputPreview: resultText,
              rawPayload: block,
            });
            cursorMs = Math.max(cursorMs, startMs + durationMs);
          }
        } else if (bType === "thinking") {
          const thought = stringifyPreview(block.thinking ?? block.text);
          const thinkTokens = usage.thinkingTokens || estimateTokens(thought);
          const durationMs = 1100 + Math.min(8000, thinkTokens * 3);
          runningContext += thinkTokens;
          spans.push({
            id: `span-${i}-${bIdx}`,
            turnIndex: Math.max(1, currentTurn),
            kind: "thinking",
            name: "Reasoning / Thinking",
            status: "ok",
            startMs,
            durationMs,
            tokens: {
              inputTokens: 0,
              cachedInputTokens: 0,
              outputTokens: 0,
              thinkingTokens: thinkTokens,
            },
            contextSizeAfter: runningContext,
            inputPreview: "",
            outputPreview: thought,
            rawPayload: block,
          });
          cursorMs = Math.max(cursorMs, startMs + durationMs);
        } else {
          const text = stringifyPreview(block.text ?? block.content);
          const kind: SpanKind = msgRole === "user" ? "user_prompt" : "llm_turn";
          const outTok = usage.outputTokens || estimateTokens(text);
          const inTok = usage.inputTokens || (kind === "llm_turn" ? runningContext : estimateTokens(text));
          runningContext = Math.max(runningContext + outTok, inTok + outTok);
          const durationMs = kind === "user_prompt" ? 120 : 1400 + Math.min(9000, outTok * 5);
          spans.push({
            id: `span-${i}-${bIdx}`,
            turnIndex: Math.max(1, currentTurn),
            kind,
            name: kind === "user_prompt" ? "User Prompt" : `${detectedModel} Response`,
            status: "ok",
            startMs,
            durationMs,
            tokens: {
              inputTokens: inTok,
              cachedInputTokens: usage.cachedInputTokens,
              outputTokens: outTok,
              thinkingTokens: bIdx === 0 ? usage.thinkingTokens : 0,
            },
            contextSizeAfter: runningContext,
            inputPreview: kind === "user_prompt" ? text : "",
            outputPreview: kind === "llm_turn" ? text : "",
            rawPayload: block,
          });
          cursorMs = Math.max(cursorMs, startMs + durationMs);
        }
      });
      continue;
    }

    // Flat event records (Trace Prism JSON, Codex/OpenAI Responses JSONL, or Generic JSONL)
    const rawType = String(data.kind ?? data.type ?? data.role ?? "").toLowerCase();
    const explicitTool = data.toolName ?? data.tool_name ?? data.tool;
    const isErr =
      Boolean(data.is_error) ||
      data.status === "error" ||
      rawType === "tool_error" ||
      rawType === "error";

    let kind: SpanKind = "llm_turn";
    if (
      rawType === "tool_call" ||
      rawType === "function_call" ||
      rawType === "tool_use" ||
      rawType === "tool_error" ||
      Boolean(explicitTool)
    ) {
      kind = isErr ? "tool_error" : "tool_call";
    } else if (rawType === "thinking" || rawType === "reasoning") {
      kind = "thinking";
    } else if (rawType === "user" || rawType === "user_prompt") {
      kind = "user_prompt";
    } else if (rawType === "compaction" || rawType === "context_compaction") {
      kind = "compaction";
    }

    const explicitTurn = data.turnIndex ?? data.turn;
    if (explicitTurn !== undefined) {
      currentTurn = Math.max(1, explicitTurn);
    } else if (kind === "user_prompt" || currentTurn === 0) {
      currentTurn += 1;
    }

    const inputObj = data.input ?? data.arguments ?? (kind === "user_prompt" ? data.content ?? data.text : undefined);
    const outputObj = data.output ?? (kind !== "user_prompt" ? data.content ?? data.text : undefined);
    const inputPreview = stringifyPreview(inputObj);
    const outputPreview = stringifyPreview(outputObj);

    const usage = normalizeUsage(data.usage as Record<string, unknown> | undefined);
    const inferredOut = usage.outputTokens || estimateTokens(outputPreview);
    const inferredIn =
      usage.inputTokens || (kind === "llm_turn" ? runningContext : estimateTokens(inputPreview));

    const explicitContext =
      typeof raw.contextSizeAfter === "number" && Number.isFinite(raw.contextSizeAfter)
        ? raw.contextSizeAfter
        : undefined;

    if (explicitContext !== undefined) {
      runningContext = explicitContext;
    } else if (kind === "compaction") {
      runningContext = Math.max(2000, Math.round(runningContext * 0.45));
    } else {
      runningContext = Math.max(runningContext + inferredOut, inferredIn + inferredOut);
    }

    const startMs =
      typeof data.startMs === "number"
        ? data.startMs
        : tsMs !== undefined && baseEpochMs !== undefined
          ? Math.max(0, tsMs - baseEpochMs)
          : cursorMs;

    const durationMs =
      data.durationMs ??
      data.duration_ms ??
      data.latency_ms ??
      (kind === "tool_call" || kind === "tool_error" ? 650 : kind === "user_prompt" ? 100 : 1800);

    const status: SpanStatus = isErr ? "error" : data.status === "warning" ? "warning" : "ok";
    const toolName = explicitTool ?? (kind === "tool_call" || kind === "tool_error" ? data.name ?? "tool" : undefined);

    spans.push({
      id: data.id ?? `span-${i + 1}`,
      turnIndex: currentTurn,
      kind,
      name: data.name ?? toolName ?? (kind === "user_prompt" ? "User Prompt" : `${detectedModel} Turn`),
      toolName,
      filePath: data.filePath ?? data.file_path ?? extractFilePath(inputObj),
      command: data.command ?? extractCommand(inputObj),
      status,
      startMs,
      durationMs: Math.max(10, durationMs),
      tokens: {
        inputTokens: inferredIn,
        cachedInputTokens: usage.cachedInputTokens,
        outputTokens: inferredOut,
        thinkingTokens: usage.thinkingTokens,
      },
      contextSizeAfter: runningContext,
      inputPreview,
      outputPreview,
      rawPayload: raw,
    });

    cursorMs = Math.max(cursorMs, startMs + Math.max(10, durationMs));
  }

  const pricing = resolveModelPricing(detectedModel);
  const titleFromFile = fileName.replace(/\.(jsonl|json|log|txt)$/i, "");

  return {
    id: `session-${Date.now()}`,
    title: sessionMeta.title ?? titleFromFile,
    subtitle: sessionMeta.subtitle ?? `Parsed ${spans.length} spans (${format})`,
    sourceFormat: format,
    model: detectedModel,
    contextLimit: pricing.contextLimit,
    createdAt: sessionMeta.createdAt ?? new Date().toISOString(),
    spans,
    parseWarnings,
  };
}
