import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Sparkles } from "lucide-react";
import type { DiagnosticFinding } from "../core/types";
import { formatDuration, formatTokens } from "../core/pricing";

interface DiagnosticsPanelProps {
  diagnostics: DiagnosticFinding[];
  activeDiagnosticId: string | null;
  onFocusDiagnostic: (finding: DiagnosticFinding) => void;
}

export function DiagnosticsPanel({
  diagnostics,
  activeDiagnosticId,
  onFocusDiagnostic,
}: DiagnosticsPanelProps) {
  return (
    <section className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">Waste &amp; Anomaly Radar</h2>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          {diagnostics.length} finding(s)
        </span>
      </div>

      {diagnostics.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <div className="font-semibold text-emerald-100">Clean Execution Profile</div>
            <p className="mt-0.5 text-emerald-300/80">
              No redundant file reads, retry loops, context bloat spikes, or secret leaks were detected.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {diagnostics.map((d) => {
            const isActive = d.id === activeDiagnosticId;
            const palette =
              d.severity === "critical"
                ? {
                    border: isActive
                      ? "border-rose-400 bg-rose-500/15"
                      : "border-rose-500/30 bg-rose-950/25 hover:border-rose-400/60",
                    badge: "bg-rose-500/20 text-rose-300",
                    Icon: AlertOctagon,
                    iconColor: "text-rose-400",
                  }
                : d.severity === "warning"
                  ? {
                      border: isActive
                        ? "border-amber-400 bg-amber-500/15"
                        : "border-amber-500/30 bg-amber-950/20 hover:border-amber-400/60",
                      badge: "bg-amber-500/20 text-amber-300",
                      Icon: AlertTriangle,
                      iconColor: "text-amber-400",
                    }
                  : {
                      border: isActive
                        ? "border-sky-400 bg-sky-500/15"
                        : "border-sky-500/30 bg-sky-950/20 hover:border-sky-400/60",
                      badge: "bg-sky-500/20 text-sky-300",
                      Icon: Info,
                      iconColor: "text-sky-400",
                    };

            const Icon = palette.Icon;

            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onFocusDiagnostic(d)}
                className={`rounded-xl border p-3.5 text-left transition ${palette.border}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${palette.iconColor}`} />
                    <span className="text-xs font-semibold text-white">{d.title}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${palette.badge}`}
                  >
                    T{d.turnRange[0]}
                    {d.turnRange[1] !== d.turnRange[0] ? `–T${d.turnRange[1]}` : ""}
                  </span>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{d.summary}</p>
                <p className="mt-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400">
                  <strong className="text-slate-200">Fix:</strong> {d.recommendation}
                </p>

                {(d.wastedTokens > 0 || d.wastedMs > 0) && (
                  <div className="mt-2 flex items-center gap-3 font-mono text-[11px] text-slate-400">
                    {d.wastedTokens > 0 && (
                      <span>Wasted: ~{formatTokens(d.wastedTokens)} tok</span>
                    )}
                    {d.wastedMs > 0 && <span>Latency impact: {formatDuration(d.wastedMs)}</span>}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
