"use client";

import { useState } from "react";

// Inline 👍/👎 for a logged interaction. Rates by interactionId (the page logs the interaction
// first, then passes its id here). On 👎 it asks for a correction: a category (triage) or note (rag).
export function FeedbackBar({
  interactionId,
  kind,
  categories,
  onRated,
}: {
  interactionId: string | null;
  kind: "rag" | "triage";
  categories?: string[];
  onRated?: () => void;
}) {
  const [state, setState] = useState<"idle" | "correcting" | "done">("idle");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");

  async function send(rating: "up" | "down", correction?: { label?: string; note?: string }) {
    if (!interactionId) return;
    await fetch("/api/feedback/rate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: interactionId, rating, correction }),
    });
    setState("done");
    onRated?.();
  }

  if (state === "done") {
    return <div className="meta" style={{ marginTop: 10 }}>✓ Thanks — feedback saved.</div>;
  }

  return (
    <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
      <div className="row" style={{ gap: 10, alignItems: "center" }}>
        <span className="muted" style={{ fontSize: 13 }}>Was this right?</span>
        <button style={{ background: "var(--panel-2)", color: "var(--text)", padding: "5px 12px" }} disabled={!interactionId} onClick={() => send("up")}>👍</button>
        <button style={{ background: "var(--panel-2)", color: "var(--text)", padding: "5px 12px" }} disabled={!interactionId} onClick={() => setState("correcting")}>👎</button>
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
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button disabled={!label} onClick={() => send("down", { label })}>Submit</button>
            </>
          ) : (
            <>
              <input type="text" placeholder="What was wrong? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button onClick={() => send("down", { note })}>Submit</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
