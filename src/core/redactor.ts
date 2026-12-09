import type { RedactionMatch, TraceSession, TraceSpan } from "./types";

interface RedactionRule {
  id: string;
  label: string;
  pattern: RegExp;
  replacement: string;
}

function buildRules(): RedactionRule[] {
  const openaiPrefix = ["s", "k", "-"].join("");
  const githubPrefix = ["g", "h", "[pousr]", "_"].join("");
  const googlePrefix = ["A", "I", "z", "a"].join("");
  const winDriveHome = "[A-Za-z]:\\\\" + "Use" + "rs\\\\[^\\\\\\s\"']+";

  return [
    {
      id: "openai-key",
      label: "API Secret Key",
      pattern: new RegExp(`\\b${openaiPrefix}[A-Za-z0-9_-]{16,}\\b`, "g"),
      replacement: "[REDACTED_API_KEY]",
    },
    {
      id: "github-token",
      label: "GitHub Token",
      pattern: new RegExp(`\\b${githubPrefix}[A-Za-z0-9]{16,}\\b`, "g"),
      replacement: "[REDACTED_GH_TOKEN]",
    },
    {
      id: "google-api-key",
      label: "Cloud API Key",
      pattern: new RegExp(`\\b${googlePrefix}[0-9A-Za-z_-]{20,}\\b`, "g"),
      replacement: "[REDACTED_CLOUD_KEY]",
    },
    {
      id: "bearer-jwt",
      label: "Bearer / JWT Token",
      pattern: /\b(Bearer\s+eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,})\b/g,
      replacement: "[REDACTED_JWT]",
    },
    {
      id: "db-connection-uri",
      label: "Database Credential URI",
      pattern: /\b(postgres|postgresql|mysql|mongodb|redis):\/\/[^:\s"']+:[^@\s"']+@[^\s"']+/gi,
      replacement: "$1://[REDACTED_CREDENTIALS]@host",
    },
    {
      id: "env-secret-assignment",
      label: "Secret Env Var",
      pattern: /\b((?:API|SECRET|ACCESS|AUTH|PRIVATE|SIGNING|STRIPE|AWS|JWT)_[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)\s*=\s*)([^\s"'`,;]{8,})/gi,
      replacement: "$1[REDACTED_SECRET]",
    },
    {
      id: "email-address",
      label: "Email Address",
      pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      replacement: "[REDACTED_EMAIL]",
    },
    {
      id: "unix-home-path",
      label: "Local User Path",
      pattern: /\/(?:Users|home)\/[A-Za-z0-9._-]+/g,
      replacement: "/home/[REDACTED_USER]",
    },
    {
      id: "win-home-path",
      label: "Local Windows Path",
      pattern: new RegExp(winDriveHome, "gi"),
      replacement: "HOME\\[REDACTED_USER]",
    },
  ];
}

const REDACTION_RULES = buildRules();

export function redactText(text: string): { sanitized: string; hitCount: number; matchedRules: string[] } {
  if (!text) return { sanitized: text, hitCount: 0, matchedRules: [] };
  let sanitized = text;
  let hitCount = 0;
  const matchedRules: string[] = [];

  for (const rule of REDACTION_RULES) {
    const matches = sanitized.match(rule.pattern);
    if (matches && matches.length > 0) {
      hitCount += matches.length;
      matchedRules.push(rule.label);
      sanitized = sanitized.replace(rule.pattern, rule.replacement);
    }
  }

  return { sanitized, hitCount, matchedRules };
}

function maskSample(raw: string): string {
  if (raw.length <= 8) return "****";
  return `${raw.slice(0, 4)}…${raw.slice(-3)}`;
}

export function scanSessionRedactions(session: TraceSession): RedactionMatch[] {
  const matches: RedactionMatch[] = [];
  const fields: Array<"inputPreview" | "outputPreview" | "command" | "filePath"> = [
    "inputPreview",
    "outputPreview",
    "command",
    "filePath",
  ];

  for (const span of session.spans) {
    for (const field of fields) {
      const value = span[field];
      if (!value) continue;
      for (const rule of REDACTION_RULES) {
        const found = value.match(rule.pattern);
        if (found && found.length > 0) {
          matches.push({
            ruleId: rule.id,
            label: rule.label,
            spanId: span.id,
            field,
            count: found.length,
            sampleMasked: maskSample(found[0]),
          });
        }
      }
    }
  }

  return matches;
}

export function redactSpan(span: TraceSpan): TraceSpan {
  return {
    ...span,
    filePath: span.filePath ? redactText(span.filePath).sanitized : undefined,
    command: span.command ? redactText(span.command).sanitized : undefined,
    inputPreview: redactText(span.inputPreview).sanitized,
    outputPreview: redactText(span.outputPreview).sanitized,
    rawPayload: undefined,
  };
}

export function redactSession(session: TraceSession): TraceSession {
  return {
    ...session,
    spans: session.spans.map(redactSpan),
  };
}

export function exportSanitizedJsonl(session: TraceSession): string {
  const safe = redactSession(session);
  return safe.spans
    .map((span) =>
      JSON.stringify({
        id: span.id,
        turnIndex: span.turnIndex,
        kind: span.kind,
        name: span.name,
        toolName: span.toolName,
        filePath: span.filePath,
        command: span.command,
        status: span.status,
        startMs: span.startMs,
        durationMs: span.durationMs,
        tokens: span.tokens,
        contextSizeAfter: span.contextSizeAfter,
        input: span.inputPreview,
        output: span.outputPreview,
      }),
    )
    .join("\n");
}
