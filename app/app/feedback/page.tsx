"use client";

import { useEffect, useState } from "react";

interface Rec {
  id: string;
  ts: string;
  kind: "rag" | "triage";
  rating: "up" | "down";
  provider: string;
  input: string;
  output: string;
  correction?: { label?: string; note?: string };
}
interface Summary {
  total: number;
  rag: { up: number; down: number };
  triage: { up: number; down: number };
  promotableTriage: number;
}

export default function FeedbackPage() {
  const [data, setData] = useState<{ summary: Summary; records: Rec[] } | null>(null);
  const [promoting, setPromoting] = useState(false);
  const [promoted, setPromoted] = useState<number | null>(null);

  const load = () =>
    fetch("/api/feedback").then((r) => r.json()).then(setData).catch(() => setData(null));
  useEffect(() => { load(); }, []);

  async function promote() {
    setPromoting(true);
    const res = await fetch("/api/feedback/promote", { method: "POST" });
    const d = await res.json();
    setPromoted(d.rows ?? 0);
    setPromoting(false);
  }

  if (!data) return <div><h1>Feedback</h1><p className="spinner">Loading…</p></div>;
  const s = data.summary;

  return (
    <div>
      <h1>Feedback — the flywheel</h1>
      <p className="muted">
        👍/👎 from the Chat and Agent pages land here. Rated triage feedback can be promoted into
        training data; retraining folds it back in (upweighted) and the eval scores should move.
      </p>

      <div className="card">
        <div className="metric-grid">
          <div className="metric"><span>Total events</span><span className="v">{s.total}</span></div>
          <div className="metric"><span>Promotable triage</span><span className="v">{s.promotableTriage}</span></div>
          <div className="metric"><span>RAG 👍 / 👎</span><span className="v">{s.rag.up} / {s.rag.down}</span></div>
          <div className="metric"><span>Triage 👍 / 👎</span><span className="v">{s.triage.up} / {s.triage.down}</span></div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Promote → retrain → measure</h2>
        <ol className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          <li>
            <button disabled={promoting} onClick={promote} style={{ margin: "4px 0" }}>
              {promoting ? "Promoting…" : "1. Promote triage feedback → training data"}
            </button>
            {promoted !== null && <span className="muted"> → wrote {promoted} rows to <code>data/feedback_tickets.csv</code></span>}
          </li>
          <li style={{ marginTop: 8 }}>Retrain: <code>cd ml &amp;&amp; ./.venv/bin/python train/train_classifier.py</code></li>
          <li style={{ marginTop: 8 }}>Restart the ML API so it loads the new model, then re-run <code>npm run eval</code></li>
          <li style={{ marginTop: 8 }}>Check <a href="/evals">/evals</a> — the triage delta should be green.</li>
        </ol>
      </div>

      <h2>Recent events</h2>
      <table>
        <thead><tr><th>Kind</th><th></th><th>Input</th><th>Model said</th><th>Correction</th></tr></thead>
        <tbody>
          {data.records.map((r) => (
            <tr key={r.id} className={r.rating === "down" ? "bad" : ""}>
              <td>{r.kind}</td>
              <td>{r.rating === "up" ? "👍" : "👎"}</td>
              <td>{r.input.length > 50 ? r.input.slice(0, 50) + "…" : r.input}</td>
              <td>{r.output.length > 40 ? r.output.slice(0, 40) + "…" : r.output}</td>
              <td>{r.correction?.label ?? r.correction?.note ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
