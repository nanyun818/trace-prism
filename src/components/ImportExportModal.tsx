import { useState, type ChangeEvent } from "react";
import { Check, Copy, Download, FileUp, ShieldCheck, X } from "lucide-react";
import type { ModelPricing, SessionAnalysis, TraceSession } from "../core/types";
import { buildMarkdownIncidentReport } from "../core/analyzer";
import { exportSanitizedJsonl } from "../core/redactor";
import { parseTraceText } from "../core/parser";

interface ImportExportModalProps {
  mode: "import" | "export" | null;
  session: TraceSession;
  analysis: SessionAnalysis;
  pricing: ModelPricing;
  onClose: () => void;
  onImportSession: (session: TraceSession) => void;
}

const SAMPLE_PASTE_PLACEHOLDER = `{"turn":1,"kind":"user_prompt","content":"Fix failing auth tests"}
{"turn":1,"kind":"tool_call","toolName":"read_file","filePath":"src/auth.ts","durationMs":340,"output":"export function login() { ... }"}
{"turn":2,"kind":"llm_turn","model":"claude-sonnet-4","durationMs":1950,"usage":{"input_tokens":14200,"cache_read_input_tokens":10800,"output_tokens":420},"output":"Patched JWT check"}`;

export function ImportExportModal({
  mode,
  session,
  analysis,
  pricing,
  onClose,
  onImportSession,
}: ImportExportModalProps) {
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!mode) return null;

  const markdownReport = buildMarkdownIncidentReport(session, analysis, pricing);
  const sanitizedJsonl = exportSanitizedJsonl(session);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseTraceText(content, file.name);
      setError(null);
      onImportSession(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse uploaded trace file.");
    }
  };

  const handlePasteSubmit = () => {
    try {
      const parsed = parseTraceText(rawText, "pasted-agent-trace.jsonl");
      setError(null);
      setRawText("");
      onImportSession(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse JSONL text.");
    }
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const triggerDownload = (content: string, fileName: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-white">
            {mode === "import"
              ? "Load Local Agent Trace (.jsonl / .json)"
              : "Privacy-Safe Redacted Export"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "import" ? (
          <div className="mt-4 space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center transition hover:border-cyan-500/60 hover:bg-slate-950">
              <FileUp className="h-7 w-7 text-cyan-400" />
              <span className="mt-2 text-sm font-medium text-slate-200">
                Choose a Claude Code, Codex, or Generic JSONL file
              </span>
              <span className="mt-1 text-xs text-slate-500">
                100% browser-local parsing — zero bytes leave your machine
              </span>
              <input
                type="file"
                accept=".jsonl,.json,.log,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Or paste raw JSONL / JSON trace lines:
              </label>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={SAMPLE_PASTE_PLACEHOLDER}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePasteSubmit}
                className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Parse &amp; Inspect
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                All exported artifacts automatically scrub API keys, JWTs, DB URIs, emails, and
                local home paths ({analysis.redactions.reduce((a, r) => a + r.count, 0)} match(es)
                sanitized).
              </span>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Markdown Incident &amp; Optimization Report
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(markdownReport, "md")}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-500/50"
                  >
                    {copiedKey === "md" ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedKey === "md" ? "Copied" : "Copy MD"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        markdownReport,
                        `${session.id}-report.md`,
                        "text/markdown;charset=utf-8",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download .md</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                {markdownReport}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <span className="text-xs text-slate-400">
                Need raw sanitized trace lines for team replay?
              </span>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    sanitizedJsonl,
                    `${session.id}-redacted.jsonl`,
                    "application/x-ndjson;charset=utf-8",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Redacted .jsonl</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
