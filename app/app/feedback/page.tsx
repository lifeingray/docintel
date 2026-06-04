"use client";

import { useEffect, useState } from "react";

import { FeedbackBar } from "../../components/FeedbackBar";

const CATEGORIES = [
  "ACCOUNT", "CANCEL", "CONTACT", "DELIVERY", "FEEDBACK", "INVOICE",
  "ORDER", "PAYMENT", "REFUND", "SHIPPING", "SUBSCRIPTION",
];

interface Rec {
  id: string;
  ts: string;
  kind: "rag" | "triage";
  rating: "up" | "down" | null;
  provider: string;
  input: string;
  output: string;
  outputDetail?: string;
  correction?: { label?: string; note?: string };
}
interface Summary {
  total: number;
  pending: number;
  rag: { up: number; down: number };
  triage: { up: number; down: number };
  promotableTriage: number;
  promotableRag: number;
}
interface Data { summary: Summary; pending: Rec[]; reviewed: Rec[] }

export default function FeedbackPage() {
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => fetch("/api/feedback").then((r) => r.json()).then(setData).catch(() => setData(null));
  useEffect(() => { load(); }, []);

  async function promote(kind: "triage" | "rag") {
    const url = kind === "triage" ? "/api/feedback/promote" : "/api/feedback/promote-rag";
    const d = await (await fetch(url, { method: "POST" })).json();
    setMsg(
      kind === "triage"
        ? `Wrote ${d.rows} training rows to data/feedback_tickets.csv. Now retrain + re-eval.`
        : `Added ${d.added} new golden case(s) (now ${d.total}). Now re-run npm run eval.`,
    );
    load();
  }

  if (!data) return <div><h1>Feedback</h1><p className="spinner">Loading…</p></div>;
  const s = data.summary;

  return (
    <div>
      <h1>Feedback — the flywheel</h1>
      <p className="muted">
        Every Chat and Agent interaction lands here for review. Rate it (👍/👎) and it moves to
        Reviewed. Reviewed triage feedback retrains the classifier; reviewed RAG questions become
        new eval cases.
      </p>

      <div className="card">
        <div className="metric-grid">
          <div className="metric"><span>Needs review</span><span className="v">{s.pending}</span></div>
          <div className="metric"><span>Total events</span><span className="v">{s.total}</span></div>
          <div className="metric"><span>Triage 👍 / 👎</span><span className="v">{s.triage.up} / {s.triage.down}</span></div>
          <div className="metric"><span>RAG 👍 / 👎</span><span className="v">{s.rag.up} / {s.rag.down}</span></div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Promote → improve → measure</h2>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          <button onClick={() => promote("triage")}>Promote triage → training data ({s.promotableTriage})</button>
          <button onClick={() => promote("rag")} style={{ background: "var(--panel-2)", color: "var(--text)" }}>
            Promote RAG → eval golden ({s.promotableRag})
          </button>
        </div>
        {msg && <div className="meta" style={{ marginTop: 10 }}>{msg}</div>}
        <ul className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
          <li><b>Triage:</b> retrain <code>cd ml &amp;&amp; ./.venv/bin/python train/train_classifier.py</code>, restart the API, then <code>npm run eval</code>.</li>
          <li><b>RAG:</b> a flagged gap shows as a failing eval case until you add a KB article (<code>data/kb/</code>) and re-ingest, then it flips to pass.</li>
        </ul>
      </div>

      {/* Needs review — rate inline */}
      <h2>Needs review ({data.pending.length})</h2>
      {data.pending.length === 0 && <p className="muted">Nothing pending. Ask something on Chat or Agent.</p>}
      {data.pending.map((r) => (
        <div key={r.id} className="card">
          <div className="meta" style={{ marginBottom: 6 }}><span className="pill">{r.kind}</span><span>{r.provider}</span><span>{new Date(r.ts).toLocaleTimeString()}</span></div>
          <div><span className="muted">in:</span> {r.input}</div>
          <div style={{ marginTop: 4 }}><span className="muted">out:</span> {r.output}{r.outputDetail ? <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>{r.outputDetail.slice(0, 280)}{r.outputDetail.length > 280 ? "…" : ""}</div> : null}</div>
          <FeedbackBar interactionId={r.id} kind={r.kind} categories={CATEGORIES} onRated={load} />
        </div>
      ))}

      {/* Reviewed history */}
      <h2>Reviewed ({data.reviewed.length})</h2>
      <table>
        <thead><tr><th>Kind</th><th></th><th>Input</th><th>Model output</th><th>Correction</th></tr></thead>
        <tbody>
          {data.reviewed.map((r) => (
            <tr key={r.id} className={r.rating === "down" ? "bad" : ""}>
              <td>{r.kind}</td>
              <td>{r.rating === "up" ? "👍" : "👎"}</td>
              <td>{r.input.length > 48 ? r.input.slice(0, 48) + "…" : r.input}</td>
              <td>{r.output.length > 40 ? r.output.slice(0, 40) + "…" : r.output}</td>
              <td>{r.correction?.label ?? r.correction?.note ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
