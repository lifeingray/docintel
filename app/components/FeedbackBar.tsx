"use client";

import { useState } from "react";

// 👍/👎 capture widget. On 👎 it asks for a correction: a corrected category (triage) or a
// short note (rag). Posts to /api/feedback. Embedded under chat answers and agent results.
export function FeedbackBar({
  kind,
  input,
  output,
  provider,
  meta,
  categories,
}: {
  kind: "rag" | "triage";
  input: string;
  output: string;
  provider: string;
  meta?: Record<string, unknown>;
  categories?: string[];
}) {
  const [state, setState] = useState<"idle" | "correcting" | "done">("idle");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");

  async function send(rating: "up" | "down", correction?: { label?: string; note?: string }) {
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, input, output, provider, meta, rating, correction }),
    });
    setState("done");
  }

  if (state === "done") {
    return <div className="meta" style={{ marginTop: 10 }}>✓ Thanks — feedback logged.</div>;
  }

  return (
    <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
      <div className="row" style={{ gap: 10, alignItems: "center" }}>
        <span className="muted" style={{ fontSize: 13 }}>Was this right?</span>
        <button
          style={{ background: "var(--panel-2)", color: "var(--text)", padding: "5px 12px" }}
          onClick={() => send("up")}
        >
          👍
        </button>
        <button
          style={{ background: "var(--panel-2)", color: "var(--text)", padding: "5px 12px" }}
          onClick={() => setState("correcting")}
        >
          👎
        </button>
      </div>

      {state === "correcting" && (
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {kind === "triage" && categories ? (
            <>
              <span className="muted" style={{ fontSize: 13 }}>Correct category:</span>
              <select
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                style={{ background: "var(--panel-2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px" }}
              >
                <option value="">choose…</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <button disabled={!label} onClick={() => send("down", { label })}>Submit</button>
            </>
          ) : (
            <>
              <input
                type="text"
                placeholder="What was wrong? (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button onClick={() => send("down", { note })}>Submit</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
