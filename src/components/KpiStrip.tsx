import {
  Activity,
  AlertTriangle,
  Clock,
  Coins,
  Database,
  Gauge,
} from "lucide-react";
import type { ModelPricing, SessionAnalysis } from "../core/types";
import { formatDuration, formatTokens, formatUsd } from "../core/pricing";

interface KpiStripProps {
  analysis: SessionAnalysis;
  pricing: ModelPricing;
}

export function KpiStrip({ analysis, pricing }: KpiStripProps) {
  const scoreTone =
    analysis.efficiencyScore >= 85
      ? "text-emerald-400"
      : analysis.efficiencyScore >= 60
        ? "text-amber-400"
        : "text-rose-400";

  const criticalCount = analysis.diagnostics.filter((d) => d.severity === "critical").length;

  const cards = [
    {
      label: "Efficiency Score",
      value: `${analysis.efficiencyScore}/100`,
      sub: `${analysis.diagnostics.length} findings (${criticalCount} critical)`,
      icon: Gauge,
      accent: scoreTone,
    },
    {
      label: "Peak Context",
      value: formatTokens(analysis.peakContextTokens),
      sub: `${analysis.contextUtilizationPct.toFixed(1)}% of ${formatTokens(pricing.contextLimit)} window`,
      icon: Database,
      accent: analysis.contextUtilizationPct > 70 ? "text-amber-400" : "text-cyan-400",
    },
    {
      label: "Estimated Cost",
      value: formatUsd(analysis.estimatedCostUsd),
      sub: `Cache saved ${formatUsd(analysis.cacheSavingsUsd)} (${(analysis.cacheHitRatio * 100).toFixed(0)}% hit)`,
      icon: Coins,
      accent: "text-violet-400",
    },
    {
      label: "Total Wall Time",
      value: formatDuration(analysis.totalDurationMs),
      sub: `${analysis.totalTurns} turns · ${analysis.totalToolCalls} tool calls`,
      icon: Clock,
      accent: "text-sky-400",
    },
    {
      label: "Est. Wasted Tokens",
      value: formatTokens(analysis.wastedTokensEstimate),
      sub:
        analysis.totalErrors > 0
          ? `${analysis.totalErrors} failed tool span(s)`
          : "Zero failed tool spans",
      icon: analysis.wastedTokensEstimate > 5_000 ? AlertTriangle : Activity,
      accent: analysis.wastedTokensEstimate > 5_000 ? "text-rose-400" : "text-emerald-400",
    },
  ];

  return (
    <section
      aria-label="Session Telemetry Summary"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-sm backdrop-blur-sm transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{card.label}</span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className={`mt-2 font-mono text-2xl font-bold tracking-tight ${card.accent}`}>
              {card.value}
            </div>
            <p className="mt-1 truncate text-xs text-slate-400">{card.sub}</p>
          </div>
        );
      })}
    </section>
  );
}
