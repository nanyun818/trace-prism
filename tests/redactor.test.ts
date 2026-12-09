import { describe, expect, it } from "vitest";
import { exportSanitizedJsonl, redactText, scanSessionRedactions } from "../src/core/redactor";
import { SAMPLE_TRACES } from "../src/core/sampleTraces";

describe("privacy redactor", () => {
  it("redacts API keys, JWTs, DB URIs, emails, and Unix user paths", () => {
    const fakeApiKey = ["sk", "proj1234567890abcdef123456"].join("-");
    const fakeJwt = [
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
      "eyJ1c2VyIjoiZGV2In0",
      "abcdefghijklmno1234567890",
    ].join(".");
    const raw = [
      `token=${fakeApiKey}`,
      `Authorization: Bearer ${fakeJwt}`,
      "DATABASE_URL=postgres://admin:secretPass99@db.local:5432/prod",
      "Owner: alice.ops@example.org",
      "Path: /home/devuser/workspace/app",
    ].join("\n");

    const { sanitized, hitCount } = redactText(raw);
    expect(hitCount).toBeGreaterThanOrEqual(5);
    expect(sanitized).toContain("[REDACTED_API_KEY]");
    expect(sanitized).toContain("[REDACTED_JWT]");
    expect(sanitized).toContain("[REDACTED_CREDENTIALS]");
    expect(sanitized).toContain("[REDACTED_EMAIL]");
    expect(sanitized).toContain("/home/[REDACTED_USER]");
    expect(sanitized).not.toContain(fakeApiKey);
    expect(sanitized).not.toContain("secretPass99");
  });

  it("scans and sanitizes the built-in incident trace for safe JSONL export", () => {
    const matches = scanSessionRedactions(SAMPLE_TRACES[0]);
    expect(matches.length).toBeGreaterThan(0);

    const exported = exportSanitizedJsonl(SAMPLE_TRACES[0]);
    expect(exported).toContain("[REDACTED_JWT]");
    expect(exported).toContain("[REDACTED_CREDENTIALS]");
    expect(exported).toContain("[REDACTED_EMAIL]");
    expect(exported).not.toContain("Pr0d_Sup3r_S3cr3t!");
    expect(exported).not.toContain("oncall-sre@acme-payments.example");
  });
});
