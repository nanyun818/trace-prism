import {
  Download,
  Eye,
  EyeOff,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { ModelPricing, TraceSession } from "../core/types";
import { MODEL_PRICING_CATALOG } from "../core/pricing";

interface HeaderBarProps {
  sessions: TraceSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  pricing: ModelPricing;
  onSelectPricing: (pricingId: string) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  redactionCount: number;
  onOpenImport: () => void;
  onOpenExport: () => void;
}

export function HeaderBar({
  sessions,
  activeSessionId,
  onSelectSession,
  pricing,
  onSelectPricing,
  privacyMode,
  onTogglePrivacy,
  redactionCount,
  onOpenImport,
  onOpenExport,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 via-sky-500 to-violet-600 shadow-lg shadow-cyan-500/20">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white">Trace Prism</h1>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-300">
                LOCAL MICROSCOPE
              </span>
            </div>
            <p className="text-xs text-slate-400">
              AI Agent JSONL Flamegraph, Context Bloat Radar &amp; Privacy Redactor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300">
            <span className="text-slate-500">Trace</span>
            <select
              aria-label="Select trace session"
              value={activeSessionId}
              onChange={(e) => onSelectSession(e.target.value)}
              className="max-w-[230px] bg-transparent font-medium text-slate-100 outline-none"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                  {s.title}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300">
            <span className="text-slate-500">Pricing</span>
            <select
              aria-label="Select model pricing"
              value={pricing.id}
              onChange={(e) => onSelectPricing(e.target.value)}
              className="bg-transparent font-medium text-slate-100 outline-none"
            >
              {MODEL_PRICING_CATALOG.map((m) => (
                <option key={m.id} value={m.id} className="bg-slate-900 text-slate-100">
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onTogglePrivacy}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              privacyMode
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20"
                : redactionCount > 0
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/20"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600"
            }`}
          >
            {privacyMode ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Redacted View</span>
                <EyeOff className="h-3 w-3 opacity-75" />
              </>
            ) : (
              <>
                {redactionCount > 0 ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>
                  {redactionCount > 0 ? `Raw (${redactionCount} secrets)` : "Raw View"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Load JSONL</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Safe Export</span>
          </button>
        </div>
      </div>
    </header>
  );
}
