# Trace Prism

**Interactive AI Agent Trace Microscope for Claude Code, Codex & OpenAI JSONL Session Logs**  
**面向 Claude Code / Codex / OpenAI Agent 会话日志的本地可视化轨迹显微镜工作台**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)

---

## Why Trace Prism? / 为什么需要 Trace Prism？

When an AI coding agent burns 100k tokens or gets stuck for 3 minutes on a bug fix, raw `.jsonl` transcripts are nearly impossible to diagnose by hand. **Trace Prism** runs 100% locally in your browser (zero telemetry, zero backend upload, no API key required) to turn raw agent session logs into an interactive observability workbench:

当 AI Coding Agent 在一次排错中烧掉 10 万 Token 或卡死几分钟时，人工翻看原始 `.jsonl` 日志几乎无从下手。**Trace Prism** 完全在浏览器本地运行（无需 API Key、零数据上传），一键把 Agent 轨迹日志转化为可视化可观测性工作台：

- **Interactive Timeline Flamegraph（交互式时间轴火焰图）**：按轮次（Turn）与 Span 类型（`LLM`、`Thinking`、`Tool`、`Error`、`Compaction`）着色展示耗时与 Token 增量，支持关键词搜索、类型筛选与「仅看异常」。
- **Context Bloat & Cost Analytics（上下文膨胀与成本剖析）**：基于 Recharts 实时绘制每轮 Active Context 增长曲线、Prompt Cache 命中曲线与工具耗时/负载热点，支持多模型实时计价切换（Claude Sonnet 4 / Opus 4 / GPT-5 Codex / o3 / Gemini 2.5 Pro）。
- **Automated Waste & Anomaly Radar（自动浪费与异常诊断雷达）**：
  - 重复文件读取检测（同一文件未修改被反复 `read_file`）
  - 工具失败重试死循环检测（连续报错空转）
  - 单次工具输出上下文膨胀尖峰（>6k Tokens）
  - Prompt Cache 命中率断崖下跌预警
  - 敏感凭据泄露扫描（API Key / JWT / DB URI / Email / 本地路径）
  - 综合会话效率评分（`0–100`）与可执行优化建议
- **Privacy-Safe One-Click Export（一键脱敏导出）**：支持浏览器内实时切换「脱敏视图 / 原始视图」，并一键复制或下载脱敏后的 **Markdown 复盘报告** 与 **安全 `.jsonl` 轨迹文件**。
- **Zero-Key Out-of-the-Box Sandbox（开箱即体验）**：内置 3 份高保真多轮 Agent 排障/重构回放数据集，同时支持拖拽上传或粘贴任意本地 Claude Code / Codex / Generic JSONL 日志。

---

## Architecture / 核心架构

```mermaid
flowchart LR
    A[Local .jsonl / .json Logs<br/>or Built-in Demo Traces] --> B[Zod Multi-Format Parser<br/>Claude Code · Codex · Generic]
    B --> C[Normalized TraceSession<br/>Turns · Spans · TokenUsage]
    C --> D[Diagnostics & Cost Engine<br/>Bloat · Redundant Reads · Loops · Cache]
    C --> E[Privacy Redaction Engine<br/>API Keys · JWT · DB URI · Paths]
    D --> F[Interactive React 19 Workbench<br/>Flamegraph · Recharts · Inspector]
    E --> F
    E --> G[Safe Export<br/>Redacted .md Report & .jsonl]
```

---

## Tech Stack / 技术栈

| Layer | Technology |
| :--- | :--- |
| UI Framework | React 19 + TypeScript 5.8 |
| Build & Dev Server | Vite 7 + Tailwind CSS v4 |
| Data Visualization | Recharts 2 + Custom Responsive Flamegraph |
| Validation & Parsing | Zod 3 (multi-format JSONL auto-detection) |
| Icons | Lucide React |
| Testing | Vitest 3 + React Testing Library + jsdom |

---

## Quick Start / 快速启动

```bash
# 1. Clone the repository
git clone https://github.com/nanyun818/trace-prism.git
cd trace-prism

# 2. Install dependencies
pnpm install   # or npm install

# 3. Launch local interactive workbench
pnpm dev       # opens http://localhost:5173

# 4. Run production build & test suite
pnpm build
pnpm test
```

No API keys or backend services are required — three realistic multi-turn traces load immediately for interactive exploration, and you can click **Load JSONL** to inspect your own local Claude Code or Codex transcripts.

---

## Supported Log Formats / 支持的日志格式

1. **Claude Code JSONL** (`type: "user" | "assistant"` with nested `thinking`, `tool_use`, and `tool_result` content blocks + `cache_read_input_tokens`)
2. **Codex / OpenAI Responses JSONL** (`function_call`, `response.output_item.done`, `cached_input_tokens`, `reasoning_tokens`)
3. **Generic / Trace Prism JSON & JSONL** (flat span objects or `{ spans: [...] }` bundles)

---

## Build & Verification Output / 实测构建与测试记录

```text
> trace-prism@0.1.0 build
> tsc -b && vite build

vite v7.3.8 building client environment for production...
✓ 2067 modules transformed.
dist/index.html                     0.69 kB │ gzip:   0.40 kB
dist/assets/index-CRp5dNc1.css     40.31 kB │ gzip:   7.10 kB
dist/assets/icons-t4JfUtyg.js      15.65 kB │ gzip:   6.09 kB
dist/assets/index-WFXIFkvL.js     333.23 kB │ gzip:  97.95 kB
dist/assets/charts-2yc0wGEb.js    410.78 kB │ gzip: 112.49 kB
✓ built in 13.21s

> trace-prism@0.1.0 test
> vitest run

 ✓ tests/redactor.test.ts (2 tests)
 ✓ tests/parser.test.ts (3 tests)
 ✓ tests/analyzer.test.ts (3 tests)
 ✓ tests/app.test.tsx (2 tests)

 Test Files  4 passed (4)
      Tests  10 passed (10)
```

---

## License

MIT License — Copyright (c) 2026 [nanyun818](https://github.com/nanyun818).
