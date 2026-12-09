import type { ModelPricing, TokenUsage } from "./types";

export const MODEL_PRICING_CATALOG: ModelPricing[] = [
  {
    id: "claude-sonnet-4",
    label: "Claude Sonnet 4",
    inputPerMillion: 3.0,
    cachedInputPerMillion: 0.3,
    outputPerMillion: 15.0,
    contextLimit: 200_000,
  },
  {
    id: "claude-opus-4",
    label: "Claude Opus 4",
    inputPerMillion: 15.0,
    cachedInputPerMillion: 1.5,
    outputPerMillion: 75.0,
    contextLimit: 200_000,
  },
  {
    id: "gpt-5-codex",
    label: "GPT-5 Codex",
    inputPerMillion: 2.5,
    cachedInputPerMillion: 0.25,
    outputPerMillion: 10.0,
    contextLimit: 256_000,
  },
  {
    id: "o3-high",
    label: "OpenAI o3",
    inputPerMillion: 10.0,
    cachedInputPerMillion: 2.5,
    outputPerMillion: 40.0,
    contextLimit: 200_000,
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    inputPerMillion: 1.25,
    cachedInputPerMillion: 0.31,
    outputPerMillion: 10.0,
    contextLimit: 1_000_000,
  },
];

export function resolveModelPricing(modelName: string): ModelPricing {
  const lower = modelName.toLowerCase();
  if (lower.includes("opus")) return MODEL_PRICING_CATALOG[1];
  if (lower.includes("codex") || lower.includes("gpt-5") || lower.includes("gpt-4")) {
    return MODEL_PRICING_CATALOG[2];
  }
  if (lower.includes("o3") || lower.includes("o4")) return MODEL_PRICING_CATALOG[3];
  if (lower.includes("gemini")) return MODEL_PRICING_CATALOG[4];
  return MODEL_PRICING_CATALOG[0];
}

export function calculateTokenCostUsd(usage: TokenUsage, pricing: ModelPricing): number {
  const uncachedInput = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
  const inputCost = (uncachedInput / 1_000_000) * pricing.inputPerMillion;
  const cachedCost = (usage.cachedInputTokens / 1_000_000) * pricing.cachedInputPerMillion;
  const outputCost = ((usage.outputTokens + usage.thinkingTokens) / 1_000_000) * pricing.outputPerMillion;
  return inputCost + cachedCost + outputCost;
}

export function calculateCacheSavingsUsd(usage: TokenUsage, pricing: ModelPricing): number {
  const diffPerMillion = Math.max(0, pricing.inputPerMillion - pricing.cachedInputPerMillion);
  return (usage.cachedInputTokens / 1_000_000) * diffPerMillion;
}

export function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(Math.round(count));
}

export function formatDuration(ms: number): string {
  if (ms >= 60_000) {
    const mins = Math.floor(ms / 60_000);
    const secs = ((ms % 60_000) / 1_000).toFixed(1);
    return `${mins}m ${secs}s`;
  }
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

export function formatUsd(usd: number): string {
  if (usd >= 1) return `$${usd.toFixed(2)}`;
  if (usd >= 0.01) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(4)}`;
}
