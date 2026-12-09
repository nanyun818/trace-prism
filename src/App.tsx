import { useMemo, useState } from "react";
import { SAMPLE_TRACES } from "./core/sampleTraces";
import { MODEL_PRICING_CATALOG, resolveModelPricing } from "./core/pricing";
import { analyzeSession } from "./core/analyzer";
import type { DiagnosticFinding, TraceSession } from "./core/types";
import { HeaderBar } from "./components/HeaderBar";
import { KpiStrip } from "./components/KpiStrip";
import { FlamegraphPanel } from "./components/FlamegraphPanel";
import { AnalyticsCharts } from "./components/AnalyticsCharts";
import { DiagnosticsPanel } from "./components/DiagnosticsPanel";
import { SpanInspector } from "./components/SpanInspector";
import { ImportExportModal } from "./components/ImportExportModal";

export default function App() {
  const [sessions, setSessions] = useState<TraceSession[]>(SAMPLE_TRACES);
  const [activeSessionId, setActiveSessionId] = useState<string>(SAMPLE_TRACES[0].id);
  const [pricingOverrideId, setPricingOverrideId] = useState<string | null>(null);
  const [privacyMode, setPrivacyMode] = useState<boolean>(true);
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(SAMPLE_TRACES[0].spans[4]?.id ?? null);
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"import" | "export" | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId],
  );

  const activePricing = useMemo(() => {
    if (pricingOverrideId) {
      const found = MODEL_PRICING_CATALOG.find((m) => m.id === pricingOverrideId);
      if (found) return found;
    }
    return resolveModelPricing(activeSession.model);
  }, [pricingOverrideId, activeSession.model]);

  const analysis = useMemo(
    () => analyzeSession(activeSession, activePricing),
    [activeSession, activePricing],
  );

  const highlightedSpanIds = useMemo(() => {
    const ids = new Set<string>();
    const activeDiag = analysis.diagnostics.find((d) => d.id === activeDiagnosticId);
    if (activeDiag) {
      activeDiag.spanIds.forEach((id) => ids.add(id));
    } else {
      analysis.diagnostics.forEach((d) => d.spanIds.forEach((id) => ids.add(id)));
    }
    return ids;
  }, [analysis.diagnostics, activeDiagnosticId]);

  const selectedSpan = useMemo(
    () => activeSession.spans.find((s) => s.id === selectedSpanId) ?? null,
    [activeSession.spans, selectedSpanId],
  );

  const handleSelectSession = (id: string) => {
    const next = sessions.find((s) => s.id === id);
    setActiveSessionId(id);
    setPricingOverrideId(null);
    setActiveDiagnosticId(null);
    setSelectedSpanId(next?.spans[0]?.id ?? null);
  };

  const handleImportSession = (imported: TraceSession) => {
    setSessions((prev) => [imported, ...prev]);
    setActiveSessionId(imported.id);
    setPricingOverrideId(null);
    setActiveDiagnosticId(null);
    setSelectedSpanId(imported.spans[0]?.id ?? null);
  };

  const handleFocusDiagnostic = (finding: DiagnosticFinding) => {
    setActiveDiagnosticId((prev) => (prev === finding.id ? null : finding.id));
    if (finding.spanIds.length > 0) {
      setSelectedSpanId(finding.spanIds[0]);
    }
  };

  const totalRedactions = analysis.redactions.reduce((acc, r) => acc + r.count, 0);

  return (
    <div className="min-h-screen text-slate-100">
      <HeaderBar
        sessions={sessions}
        activeSessionId={activeSession.id}
        onSelectSession={handleSelectSession}
        pricing={activePricing}
        onSelectPricing={setPricingOverrideId}
        privacyMode={privacyMode}
        onTogglePrivacy={() => setPrivacyMode((v) => !v)}
        redactionCount={totalRedactions}
        onOpenImport={() => setModalMode("import")}
        onOpenExport={() => setModalMode("export")}
      />

      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">{activeSession.title}</h2>
            {activeSession.subtitle && (
              <p className="text-xs text-slate-400">{activeSession.subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1">
              format: {activeSession.sourceFormat}
            </span>
            <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1">
              model: {activeSession.model}
            </span>
          </div>
        </div>

        <KpiStrip analysis={analysis} pricing={activePricing} />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            <FlamegraphPanel
              spans={activeSession.spans}
              totalDurationMs={analysis.totalDurationMs}
              selectedSpanId={selectedSpanId}
              highlightedSpanIds={highlightedSpanIds}
              onSelectSpan={setSelectedSpanId}
            />
            <AnalyticsCharts analysis={analysis} />
          </div>

          <div className="xl:col-span-4">
            <SpanInspector
              span={selectedSpan}
              pricing={activePricing}
              privacyMode={privacyMode}
              onClose={() => setSelectedSpanId(null)}
            />
          </div>
        </div>

        <DiagnosticsPanel
          diagnostics={analysis.diagnostics}
          activeDiagnosticId={activeDiagnosticId}
          onFocusDiagnostic={handleFocusDiagnostic}
        />
      </main>

      <ImportExportModal
        mode={modalMode}
        session={activeSession}
        analysis={analysis}
        pricing={activePricing}
        onClose={() => setModalMode(null)}
        onImportSession={handleImportSession}
      />
    </div>
  );
}
