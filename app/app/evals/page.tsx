"use client";

import { useEffect, useState } from "react";

interface RunSummary {
  provider: string;
  rag: {
    n: number;
    retrievalHitRate: number;
    citationValidRate: number;
    refusalCorrectRate: number;
    faithfulnessAvg: number | null;
    nJudged: number;
    avgLatencyMs: number;
    genCostUsd: number;
  };
  triage: { n: number; accuracy: number; macroF1: number; avgLatencyMs: number };
  totalCostUsd: number;
  rows: {
    rag: { id: string; retrievalHit: boolean | null; citationValid: boolean; refusalCorrect: boolean | null; judge: { score: number; reason: string } | null; answer: string }[];
    triage: { id: string; expected: string; predicted: string; confidence: number; correct: boolean }[];
  };
}
interface RunFile {
  timestamp: string;
  gitCommit: string;
  judge: string;
  judgeSelfBias: boolean;
  spentUsd: number;
  models: { ollama: string; anthropic: string };
  runs: RunSummary[];
}
interface EvalData { latest: RunFile | null; previous: RunFile | null; history: { timestamp: string }[] }

const fmtPct = (n: number | null) => (n === null ? "n/a" : `${(n * 100).toFixed(0)}%`);

function Delta({ cur, prev, kind }: { cur: number | null; prev: number | null | undefined; kind: "pct" | "score" | "cost" | "ms" }) {
  if (cur === null || prev === null || prev === undefined) return null;
  const d = cur - prev;
  if (Math.abs(d) < 1e-9) return <span className="delta-flat"> ±0</span>;
  // For cost & latency, down is good; for quality metrics, up is good.
  const goodWhenUp = kind === "pct" || kind === "score";
  const good = goodWhenUp ? d > 0 : d < 0;
  const cls = good ? "delta-up" : "delta-down";
  const shown = kind === "pct" ? `${(d * 100).toFixed(0)}pp` : kind === "cost" ? `$${d.toFixed(5)}` : kind === "ms" ? `${Math.round(d)}ms` : d.toFixed(2);
  return <span className={cls}> {d > 0 ? "▲" : "▼"}{shown.replace("-", "")}</span>;
}

export default function EvalsPage() {
  const [data, setData] = useState<EvalData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/evals")
      .then((r) => r.json())
      .then((d) => (d.error ? setError(d.error) : setData(d)))
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <div><h1>Evals</h1><div className="card" style={{ borderColor: "#7f1d1d" }}>{error}</div></div>;
  if (!data) return <div><h1>Evals</h1><p className="spinner">Loading results…</p></div>;
  if (!data.latest)
    return (
      <div>
        <h1>Evals — Observability</h1>
        <div className="card">No eval runs yet. Run <code>npm run eval</code> to generate results.</div>
      </div>
    );

  const { latest, previous } = data;
  const prevByProvider = (p: string) => previous?.runs.find((r) => r.provider === p);

  return (
    <div>
      <h1>Evals — Observability</h1>
      <p className="muted">
        Golden-set scores for the real pipelines, with cost &amp; latency and a delta vs the
        previous run. Re-run with <code>npm run eval</code>.
      </p>

      <div className="meta" style={{ marginBottom: 8 }}>
        <span>run: {new Date(latest.timestamp).toLocaleString()}</span>
        <span>commit: {latest.gitCommit}</span>
        <span>judge: {latest.judge}</span>
        <span>spend: ${latest.spentUsd.toFixed(5)}</span>
        <span>history: {data.history.length} run(s)</span>
      </div>

      {latest.judgeSelfBias && (
        <div className="warn-banner">
          ⚠ The faithfulness judge ({latest.judge}) is also a system under test — scores it gives
          its own outputs are self-biased and read optimistically. Add an <code>ANTHROPIC_API_KEY</code>{" "}
          to judge with an independent model.
        </div>
      )}

      {latest.runs.map((r) => {
        const prev = prevByProvider(r.provider);
        return (
          <div key={r.provider} className="card">
            <h2 style={{ marginTop: 0 }}>
              {r.provider}{" "}
              <span className="pill">{r.provider === "ollama" ? latest.models.ollama : latest.models.anthropic}</span>
            </h2>
            <div className="metric-grid">
              <div className="metric"><span>RAG retrieval hit-rate</span><span className="v">{fmtPct(r.rag.retrievalHitRate)}<Delta cur={r.rag.retrievalHitRate} prev={prev?.rag.retrievalHitRate} kind="pct" /></span></div>
              <div className="metric"><span>Triage accuracy</span><span className="v">{fmtPct(r.triage.accuracy)}<Delta cur={r.triage.accuracy} prev={prev?.triage.accuracy} kind="pct" /></span></div>
              <div className="metric"><span>Citation validity</span><span className="v">{fmtPct(r.rag.citationValidRate)}<Delta cur={r.rag.citationValidRate} prev={prev?.rag.citationValidRate} kind="pct" /></span></div>
              <div className="metric"><span>Triage macro-F1</span><span className="v">{r.triage.macroF1.toFixed(2)}<Delta cur={r.triage.macroF1} prev={prev?.triage.macroF1} kind="score" /></span></div>
              <div className="metric"><span>Refusal correctness</span><span className="v">{fmtPct(r.rag.refusalCorrectRate)}<Delta cur={r.rag.refusalCorrectRate} prev={prev?.rag.refusalCorrectRate} kind="pct" /></span></div>
              <div className="metric"><span>Faithfulness (judge)</span><span className="v">{r.rag.faithfulnessAvg?.toFixed(2) ?? "n/a"}/5<Delta cur={r.rag.faithfulnessAvg} prev={prev?.rag.faithfulnessAvg} kind="score" /></span></div>
              <div className="metric"><span>Cost / run</span><span className="v">${r.totalCostUsd.toFixed(5)}<Delta cur={r.totalCostUsd} prev={prev?.totalCostUsd} kind="cost" /></span></div>
              <div className="metric"><span>Avg latency / question</span><span className="v">{r.rag.avgLatencyMs}ms<Delta cur={r.rag.avgLatencyMs} prev={prev?.rag.avgLatencyMs} kind="ms" /></span></div>
            </div>
          </div>
        );
      })}

      {/* Triage drill-down for the first provider (routing is provider-independent). */}
      <h2>Triage — per ticket ({latest.runs[0]?.provider})</h2>
      <table>
        <thead><tr><th>ID</th><th>Expected</th><th>Predicted</th><th className="num">Conf.</th><th></th></tr></thead>
        <tbody>
          {latest.runs[0]?.rows.triage.map((t) => (
            <tr key={t.id} className={t.correct ? "" : "bad"}>
              <td>{t.id}</td><td>{t.expected}</td><td>{t.predicted}</td>
              <td className="num">{(t.confidence * 100).toFixed(0)}%</td>
              <td>{t.correct ? "✓" : "✗"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>RAG — per question ({latest.runs[0]?.provider})</h2>
      <table>
        <thead><tr><th>ID</th><th>Retrieval</th><th>Citation</th><th>Refusal</th><th className="num">Faith</th></tr></thead>
        <tbody>
          {latest.runs[0]?.rows.rag.map((q) => {
            const ok = (q.retrievalHit ?? true) && q.citationValid && (q.refusalCorrect ?? true);
            return (
              <tr key={q.id} className={ok ? "" : "bad"}>
                <td>{q.id}</td>
                <td>{q.retrievalHit === null ? "—" : q.retrievalHit ? "✓ hit" : "✗ miss"}</td>
                <td>{q.citationValid ? "✓" : "✗"}</td>
                <td>{q.refusalCorrect === null ? "—" : q.refusalCorrect ? "✓" : "✗"}</td>
                <td className="num">{q.judge ? `${q.judge.score}/5` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
