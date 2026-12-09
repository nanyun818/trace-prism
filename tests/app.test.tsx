import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";

describe("Trace Prism App", () => {
  it("renders dashboard telemetry, flamegraph, diagnostics, and allows switching traces", () => {
    render(<App />);

    expect(screen.getByText("Trace Prism")).toBeInTheDocument();
    expect(screen.getByText("Interactive Timeline Flamegraph")).toBeInTheDocument();
    expect(screen.getByText("Waste & Anomaly Radar")).toBeInTheDocument();
    expect(screen.getByText(/Efficiency Score/i)).toBeInTheDocument();

    // Switch to clean Codex preset trace
    const select = screen.getByLabelText("Select trace session");
    fireEvent.change(select, { target: { value: "demo-codex-checkout-refactor" } });

    expect(screen.getByRole("heading", { name: /Codex · React Checkout State Refactor/i })).toBeInTheDocument();
    expect(screen.getByText(/Clean Execution Profile/i)).toBeInTheDocument();
  });

  it("opens Load JSONL modal and imports a custom pasted trace", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Load JSONL/i }));
    const textarea = screen.getByPlaceholderText(/Fix failing auth tests/i);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify({
          turn: 1,
          kind: "tool_call",
          toolName: "custom_search",
          durationMs: 420,
          output: "matched 3 files",
        }),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Inspect/i }));

    expect(screen.getAllByText("custom_search").length).toBeGreaterThan(0);
  });
});
