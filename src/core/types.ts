export type TraceFormat = "claude-code" | "codex-openai" | "generic-jsonl";

export type SpanKind =
  | "llm_turn"
  | "thinking"
  | "tool_call"
  | "tool_error"
  | "user_prompt"
  | "compaction";

export type SpanStatus = "ok" | "error" | "warning";

export interface TokenUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
}

export interface TraceSpan {
  id: string;
  turnIndex: number;
  parentId?: string;
  kind: SpanKind;
  name: string;
  toolName?: string;
  filePath?: string;
  command?: string;
  status: SpanStatus;
  startMs: number;
  durationMs: number;
  tokens: TokenUsage;
  contextSizeAfter: number;
  inputPreview: string;
  outputPreview: string;
  rawPayload?: Record<string, unknown>;
}

export interface TraceSession {
  id: string;
  title: string;
  subtitle?: string;
  sourceFormat: TraceFormat;
  model: string;
  contextLimit: number;
  createdAt: string;
  spans: TraceSpan[];
  parseWarnings: string[];
}

export interface ModelPricing {
  id: string;
  label: string;
  inputPerMillion: number;
  cachedInputPerMillion: number;
  outputPerMillion: number;
  contextLimit: number;
}

export type DiagnosticCategory =
  | "redundant_read"
  | "retry_loop"
  | "bloat_spike"
  | "cache_drop"
  | "latency_outlier"
  | "secret_exposure";

export type DiagnosticSeverity = "critical" | "warning" | "info";

export interface DiagnosticFinding {
  id: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  title: string;
  summary: string;
  recommendation: string;
  wastedTokens: number;
  wastedMs: number;
  spanIds: string[];
  turnRange: [number, number];
}

export interface TurnMetric {
  turnIndex: number;
  label: string;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  contextSize: number;
  durationMs: number;
  costUsd: number;
  toolCalls: number;
  errors: number;
  cacheHitRatio: number;
}

export interface ToolSummary {
  toolName: string;
  calls: number;
  errors: number;
  totalMs: number;
  avgMs: number;
  totalOutputTokens: number;
}

export interface RedactionMatch {
  ruleId: string;
  label: string;
  spanId: string;
  field: "inputPreview" | "outputPreview" | "command" | "filePath";
  count: number;
  sampleMasked: string;
}

export interface SessionAnalysis {
  totalDurationMs: number;
  totalSpans: number;
  totalTurns: number;
  totalToolCalls: number;
  totalErrors: number;
  peakContextTokens: number;
  contextUtilizationPct: number;
  totalInputTokens: number;
  totalCachedTokens: number;
  totalOutputTokens: number;
  totalThinkingTokens: number;
  cacheHitRatio: number;
  estimatedCostUsd: number;
  cacheSavingsUsd: number;
  wastedTokensEstimate: number;
  efficiencyScore: number;
  turns: TurnMetric[];
  tools: ToolSummary[];
  diagnostics: DiagnosticFinding[];
  redactions: RedactionMatch[];
}
