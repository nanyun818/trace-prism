import { describe, expect, it } from "vitest";
import { analyzeSession, buildMarkdownIncidentReport } from "../src/core/analyzer";
import { MODEL_PRICING_CATALOG } from "../src/core/pricing";
import { SAMPLE_TRACES } from "../src/core/sampleTraces";

describe("analyzeSession", () => {
  it("flags redundant reads, retry thrashing, bloat spikes, cache drop, and secrets on incident trace", () => {
    const incident = SAMPLE_TRACES[0];
    const pricing = MODEL_PRICING_CATALOG[0];
    const analysis = analyzeSession(incident, pricing);

    const categories = new Set(analysis.diagnostics.map((d) => d.category));
    expect(categories.has("redundant_read")).toBe(true);
    expect(categories.has("retry_loop")).toBe(true);
    expect(categories.has("bloat_spike")).toBe(true);
    expect(categories.has("cache_drop")).toBe(true);
    expect(categories.has("secret_exposure")).toBe(true);

    expect(analysis.totalErrors).toBe(3);
    expect(analysis.efficiencyScore).toBeLessThan(65);
    expect(analysis.estimatedCostUsd).toBeGreaterThan(0);
    expect(analysis.wastedTokensEstimate).toBeGreaterThan(15_000);
  });

  it("scores the clean Codex refactor session high with zero errors", () => {
    const clean = SAMPLE_TRACES[1];
    const pricing = MODEL_PRICING_CATALOG[2];
    const analysis = analyzeSession(clean, pricing);

    expect(analysis.totalErrors).toBe(0);
    expect(analysis.cacheHitRatio).toBeGreaterThan(0.75);
    expect(analysis.efficiencyScore).toBeGreaterThanOrEqual(85);
  });

  it("generates a sanitized Markdown incident report with zero raw secrets", () => {
    const incident = SAMPLE_TRACES[0];
    const pricing = MODEL_PRICING_CATALOG[0];
    const analysis = analyzeSession(incident, pricing);
    const report = buildMarkdownIncidentReport(incident, analysis, pricing);

    expect(report).toContain("# Trace Prism Report");
    expect(report).toContain("## Diagnostics & Optimization Findings");
    expect(report).toContain("## Tool Call Breakdown");
    expect(report).not.toContain("Pr0d_Sup3r_S3cr3t!");
  });
});
