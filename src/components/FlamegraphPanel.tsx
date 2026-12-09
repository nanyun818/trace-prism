import { useMemo, useState } from "react";
import { Filter, Flame, Search } from "lucide-react";
import type { SpanKind, TraceSpan } from "../core/types";
import { formatDuration, formatTokens } from "../core/pricing";

interface FlamegraphPanelProps {
  spans: TraceSpan[];
  totalDurationMs: number;
  selectedSpanId: string | null;
  highlightedSpanIds: Set<string>;
  onSelectSpan: (spanId: string) => void;
}

const KIND_STYLES: Record<SpanKind, { bar: string; badge: string; label: string }> = {
  user_prompt: {
    bar: "from-slate-500 to-slate-400 border-slate-300/40",
    badge: "bg-slate-500/20 text-slate-200 border-slate-500/30",
    label: "User",
  },
  llm_turn: {
    bar: "from-cyan-500 to-sky-400 border-cyan-300/40",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    label: "LLM",
  },
  thinking: {
    bar: "from-violet-500 to-fuchsia-500 border-violet-300/40",
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    label: "Think",
  },
  tool_call: {
    bar: "from-emerald-500 to-teal-400 border-emerald-300/40",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    label: "Tool",
  },
  tool_error: {
    bar: "from-rose-600 to-orange-500 border-rose-300/60",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    label: "Error",
  },
  compaction: {
    bar: "from-amber-500 to-yellow-400 border-amber-200/50",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    label: "Compact",
  },
};

export function FlamegraphPanel({
  spans,
  totalDurationMs,
  selectedSpanId,
  highlightedSpanIds,
  onSelectSpan,
}: FlamegraphPanelProps) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [onlyErrorsOrAlerts, setOnlyErrorsOrAlerts] = useState(false);

  const safeTotal = Math.max(totalDurationMs, 1);

  const filteredSpans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spans.filter((span) => {
      if (kindFilter !== "all" && span.kind !== kindFilter) return false;
      if (
        onlyErrorsOrAlerts &&
        span.status !== "error" &&
        span.status !== "warning" &&
        !highlightedSpanIds.has(span.id)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        span.name.toLowerCase().includes(q) ||
        (span.toolName ?? "").toLowerCase().includes(q) ||
        (span.filePath ?? "").toLowerCase().includes(q) ||
        (span.command ?? "").toLowerCase().includes(q) ||
        span.inputPreview.toLowerCase().includes(q) ||
        span.outputPreview.toLowerCase().includes(q)
      );
    });
  }, [spans, search, kindFilter, onlyErrorsOrAlerts, highlightedSpanIds]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <section className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Interactive Timeline Flamegraph</h2>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {filteredSpans.length}/{spans.length} spans
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tools, files, output..."
              className="w-52 rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-xs text-slate-300">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            <select
              aria-label="Filter by span kind"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="bg-transparent text-slate-200 outline-none"
            >
              <option value="all" className="bg-slate-900">All Kinds</option>
              <option value="llm_turn" className="bg-slate-900">LLM Turns</option>
              <option value="thinking" className="bg-slate-900">Thinking</option>
              <option value="tool_call" className="bg-slate-900">Tool Calls</option>
              <option value="tool_error" className="bg-slate-900">Tool Errors</option>
              <option value="compaction" className="bg-slate-900">Compactions</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setOnlyErrorsOrAlerts((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              onlyErrorsOrAlerts
                ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                : "border-slate-800 bg-slate-950/80 text-slate-400 hover:text-slate-200"
            }`}
          >
            Anomalies Only
          </button>
        </div>
      </div>

      {/* Time ruler */}
      <div className="mb-2 grid grid-cols-12 items-center border-b border-slate-800/80 pb-2 text-[11px] font-mono text-slate-500">
        <div className="col-span-4 pr-3">TURN / SPAN</div>
        <div className="col-span-6 flex justify-between px-1">
          {ticks.map((t) => (
            <span key={t}>{formatDuration(safeTotal * t)}</span>
          ))}
        </div>
        <div className="col-span-2 text-right">TIME / OUT TOK</div>
      </div>

      {/* Swimlane rows */}
      <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
        {filteredSpans.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
            No spans match your current filter.
          </div>
        ) : (
          filteredSpans.map((span) => {
            const style = KIND_STYLES[span.kind];
            const leftPct = Math.min(97, (span.startMs / safeTotal) * 100);
            const widthPct = Math.max(1.8, Math.min(100 - leftPct, (span.durationMs / safeTotal) * 100));
            const isSelected = span.id === selectedSpanId;
            const isHighlighted = highlightedSpanIds.has(span.id);
            const subtitle = span.filePath
              ? span.filePath.split(/[\\/]/).pop()
              : span.command
                ? span.command
                : "";

            return (
              <button
                key={span.id}
                type="button"
                onClick={() => onSelectSpan(span.id)}
                className={`group grid w-full grid-cols-12 items-center rounded-lg border px-2.5 py-2 text-left transition ${
                  isSelected
                    ? "border-cyan-400/70 bg-cyan-500/10 shadow-sm shadow-cyan-500/10"
                    : isHighlighted
                      ? "border-amber-500/40 bg-amber-500/5 hover:border-amber-400/70"
                      : "border-transparent bg-slate-950/50 hover:border-slate-700 hover:bg-slate-800/50"
                }`}
              >
                <div className="col-span-4 flex min-w-0 items-center gap-2 pr-3">
                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                    T{span.turnIndex}
                  </span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${style.badge}`}
                  >
                    {style.label}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-100">{span.name}</div>
                    {subtitle && (
                      <div className="truncate font-mono text-[10px] text-slate-400">
                        {subtitle}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-span-6 px-1">
                  <div className="relative h-5 w-full rounded bg-slate-900/90">
                    <div
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute top-0.5 bottom-0.5 rounded-sm border bg-gradient-to-r ${style.bar} transition-all group-hover:brightness-110`}
                    />
                  </div>
                </div>

                <div className="col-span-2 text-right font-mono text-[11px]">
                  <div className="text-slate-200">{formatDuration(span.durationMs)}</div>
                  <div className="text-[10px] text-slate-400">
                    {span.tokens.outputTokens > 0
                      ? `+${formatTokens(span.tokens.outputTokens)}`
                      : span.tokens.thinkingTokens > 0
                        ? `~${formatTokens(span.tokens.thinkingTokens)} thk`
                        : `${formatTokens(span.contextSizeAfter)} ctx`}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
