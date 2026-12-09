import { describe, expect, it } from "vitest";
import { parseTraceText } from "../src/core/parser";

describe("parseTraceText", () => {
  it("parses Claude Code message content blocks including tool_use and tool_result pairing", () => {
    const jsonl = [
      JSON.stringify({
        type: "user",
        sessionId: "sess-100",
        timestamp: "2026-12-09T10:00:00.000Z",
        message: { role: "user", content: [{ type: "text", text: "Check auth bug" }] },
      }),
      JSON.stringify({
        type: "assistant",
        sessionId: "sess-100",
        timestamp: "2026-12-09T10:00:02.000Z",
        message: {
          role: "assistant",
          model: "claude-sonnet-4",
          usage: { input_tokens: 12000, cache_read_input_tokens: 9000, output_tokens: 300 },
          content: [
            { type: "thinking", thinking: "Inspecting auth handler" },
            {
              type: "tool_use",
              id: "tu_1",
              name: "read_file",
              input: { file_path: "src/auth.ts" },
            },
          ],
        },
      }),
      JSON.stringify({
        type: "user",
        sessionId: "sess-100",
        timestamp: "2026-12-09T10:00:03.000Z",
        message: {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: "tu_1",
              content: "export const verify = () => true;",
              is_error: false,
            },
          ],
        },
      }),
    ].join("\n");

    const session = parseTraceText(jsonl, "claude-session.jsonl");
    expect(session.sourceFormat).toBe("claude-code");
    expect(session.model).toBe("claude-sonnet-4");
    expect(session.spans.length).toBe(3);

    const readSpan = session.spans.find((s) => s.id === "tu_1");
    expect(readSpan).toBeDefined();
    expect(readSpan?.filePath).toBe("src/auth.ts");
    expect(readSpan?.outputPreview).toContain("export const verify");
  });

  it("parses Codex/OpenAI flat JSONL events and tolerates malformed lines", () => {
    const jsonl = [
      JSON.stringify({
        type: "function_call",
        call_id: "call_42",
        tool_name: "shell",
        model: "gpt-5-codex",
        duration_ms: 1450,
        arguments: { command: "pnpm test" },
        output: "All 12 tests passed",
      }),
      "{broken-json-line",
      JSON.stringify({
        type: "response.output_item.done",
        model: "gpt-5-codex",
        duration_ms: 980,
        usage: { input_tokens: 15000, cached_input_tokens: 12500, output_tokens: 240 },
        content: "Done fixing tests.",
      }),
    ].join("\n");

    const session = parseTraceText(jsonl, "codex-run.jsonl");
    expect(session.sourceFormat).toBe("codex-openai");
    expect(session.spans.length).toBe(2);
    expect(session.parseWarnings.length).toBe(1);
    expect(session.spans[0].command).toBe("pnpm test");
    expect(session.spans[1].tokens.cachedInputTokens).toBe(12500);
  });

  it("throws a clear error on empty trace input", () => {
    expect(() => parseTraceText("   \n  ")).toThrow(/empty/i);
  });
});
