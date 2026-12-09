import { Clock, Code2, FileCode, ShieldCheck, Terminal, X } from "lucide-react";
import type { ModelPricing, TraceSpan } from "../core/types";
import { calculateTokenCostUsd, formatDuration, formatTokens, formatUsd } from "../core/pricing";
import { redactText } from "../core/redactor";

interface SpanInspectorProps {
  span: TraceSpan | null;
  pricing: ModelPricing;
  privacyMode: boolean;
  onClose: () => void;
}

export function SpanInspector({ span, pricing, privacyMode, onClose }: SpanInspectorProps) {
  if (!span) {
    return (
      <aside className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center">
        <Code2 className="h-8 w-8 text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-300">Select a Span to Inspect</p>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          Click any flamegraph bar or diagnostic card to inspect formatted tool inputs, outputs,
          token deltas, and secret redaction highlights.
        </p>
      </aside>
    );
  }

  const inputRes = privacyMode ? redactText(span.inputPreview) : { sanitized: span.inputPreview, hitCount: 0, matchedRules: [] };
  const outputRes = privacyMode ? redactText(span.outputPreview) : { sanitized: span.outputPreview, hitCount: 0, matchedRules: [] };
  const pathText = span.filePath
    ? privacyMode
      ? redactText(span.filePath).sanitized
      : span.filePath
    : undefined;
  const cmdText = span.command
    ? privacyMode
      ? redactText(span.command).sanitized
      : span.command
    : undefined;
  const spanCost = calculateTokenCostUsd(span.tokens, pricing);
  const redactedHits = inputRes.hitCount + outputRes.hitCount;

  return (
    <aside className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-slate-900/85 p-4 shadow-lg">
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              Turn {span.turnIndex}
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
              {span.kind}
            </span>
            {span.status === "error" && (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                ERROR
              </span>
            )}
          </div>
          <h3 className="mt-1.5 truncate text-sm font-semibold text-white">{span.name}</h3>
          <p className="font-mono text-[11px] text-slate-400">ID: {span.id}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Telemetry grid */}
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[10px] text-slate-500">
            <Clock className="h-3 w-3" /> DURATION
          </div>
          <div className="mt-1 text-slate-100">{formatDuration(span.durationMs)}</div>
          <div className="text-[10px] text-slate-500">start +{formatDuration(span.startMs)}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-500">SPAN COST</div>
          <div className="mt-1 text-violet-300">{formatUsd(spanCost)}</div>
          <div className="text-[10px] text-slate-500">
            ctx {formatTokens(span.contextSizeAfter)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-500">INPUT / CACHED</div>
          <div className="mt-1 text-cyan-300">
            {formatTokens(span.tokens.inputTokens)} / {formatTokens(span.tokens.cachedInputTokens)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-500">OUTPUT / THINK</div>
          <div className="mt-1 text-emerald-300">
            {formatTokens(span.tokens.outputTokens)} / {formatTokens(span.tokens.thinkingTokens)}
          </div>
        </div>
      </div>

      {privacyMode && redactedHits > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Redacted {redactedHits} sensitive token(s) in this span preview.</span>
        </div>
      )}

      {pathText && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
          <FileCode className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="truncate">{pathText}</span>
        </div>
      )}

      {cmdText && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 font-mono text-[11px] text-amber-200">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate">{cmdText}</span>
        </div>
      )}

      <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
        {inputRes.sanitized && (
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Input / Tool Arguments
            </div>
            <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
              {inputRes.sanitized}
            </pre>
          </div>
        )}

        {outputRes.sanitized && (
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Output / Observation
            </div>
            <pre className="max-h-60 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
              {outputRes.sanitized}
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
}
