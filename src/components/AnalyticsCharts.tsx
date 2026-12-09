import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";
import type { SessionAnalysis } from "../core/types";
import { formatDuration, formatTokens, formatUsd } from "../core/pricing";

interface AnalyticsChartsProps {
  analysis: SessionAnalysis;
}

export function AnalyticsCharts({ analysis }: AnalyticsChartsProps) {
  const turnData = analysis.turns.map((t) => ({
    turn: t.label,
    contextK: Number((t.contextSize / 1000).toFixed(1)),
    cachedK: Number((t.cachedTokens / 1000).toFixed(1)),
    uncachedK: Number((Math.max(0, t.inputTokens - t.cachedTokens) / 1000).toFixed(1)),
    costCents: Number((t.costUsd * 100).toFixed(2)),
    durationSec: Number((t.durationMs / 1000).toFixed(2)),
  }));

  const toolData = analysis.tools.slice(0, 6).map((t) => ({
    tool: t.toolName,
    totalSec: Number((t.totalMs / 1000).toFixed(2)),
    calls: t.calls,
    errors: t.errors,
    outputK: Number((t.totalOutputTokens / 1000).toFixed(1)),
  }));

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Context Growth Curve */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Context Growth &amp; Cache Curve</h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">Tokens (k) per Turn</span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={200}>
            <AreaChart data={turnData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="ctxGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="cacheGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="turn" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} unit="k" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #334155",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="contextK"
                name="Active Context (k)"
                stroke="#06b6d4"
                strokeWidth={2}
                fill="url(#ctxGrad)"
              />
              <Area
                type="monotone"
                dataKey="cachedK"
                name="Cached Input (k)"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#cacheGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tool Latency & Output Hotspots */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">Tool Latency &amp; Payload Hotspots</h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Est. Total {formatUsd(analysis.estimatedCostUsd)}
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={200}>
            <BarChart data={toolData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="tool" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} unit="s" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #334155",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="totalSec" name="Total Time (s)" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="outputK" name="Output Tokens (k)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {analysis.tools.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800/80 pt-3">
            {analysis.tools.slice(0, 5).map((t) => (
              <div
                key={t.toolName}
                className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 font-mono text-[11px] text-slate-300"
              >
                <span className="font-semibold text-white">{t.toolName}</span>{" "}
                <span className="text-slate-400">
                  {t.calls}x · {formatDuration(t.totalMs)} · {formatTokens(t.totalOutputTokens)} tok
                </span>
                {t.errors > 0 && (
                  <span className="ml-1.5 text-rose-400">({t.errors} err)</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
