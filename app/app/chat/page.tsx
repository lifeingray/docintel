"use client";

import { useState } from "react";

import { FeedbackBar } from "../../components/FeedbackBar";

interface SearchHit {
  id: string;
  text: string;
  metadata: { article_id: string; title: string; category: string; section: string; source: string };
  score: number;
}
interface RagResult {
  answer: string;
  contexts: SearchHit[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
  latencyMs: number;
  provider: string;
  model: string;
}

const SAMPLES = [
  "How long is a password reset link valid?",
  "Can I get a refund on an annual plan?",
  "What happens when an API key hits the rate limit?",
  "What's the meaning of life?", // out-of-scope: should decline
];

// Render inline [n] citation markers as superscripts.
function renderAnswer(text: string) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[(\d+)\]$/);
    return m ? <sup key={i}>[{m[1]}]</sup> : <span key={i}>{p}</span>;
  });
}

export default function ChatPage() {
  const [q, setQ] = useState("");
  const [provider, setProvider] = useState<"ollama" | "anthropic">("ollama");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RagResult | null>(null);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    setLoading(true);
    setError(null);
    setResult(null);
    setInteractionId(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, provider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "request failed");
      setResult(data as RagResult);
      // Log this interaction so it lands in the review queue (even before it's rated).
      const logged = await fetch("/api/feedback/interaction", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "rag",
          provider: data.provider,
          input: question,
          output: data.answer,
          meta: { articleIds: data.contexts.map((c: SearchHit) => c.metadata.article_id) },
        }),
      }).then((r) => r.json()).catch(() => null);
      setInteractionId(logged?.id ?? null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1>Chat — Retrieval-augmented Q&amp;A</h1>
      <p className="muted">Answers come only from the knowledge base, with inline citations.</p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            value={q}
            placeholder="Ask about billing, accounts, orders, the API…"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && q.trim() && ask(q.trim())}
          />
          <button disabled={loading || !q.trim()} onClick={() => ask(q.trim())}>
            {loading ? "…" : "Ask"}
          </button>
        </div>
        <div className="row" style={{ marginTop: 12, justifyContent: "space-between" }}>
          <div className="row" style={{ gap: 14 }}>
            <label className="muted" style={{ fontSize: 13 }}>
              <input
                type="radio"
                checked={provider === "ollama"}
                onChange={() => setProvider("ollama")}
              />{" "}
              Local (Ollama)
            </label>
            <label className="muted" style={{ fontSize: 13 }}>
              <input
                type="radio"
                checked={provider === "anthropic"}
                onChange={() => setProvider("anthropic")}
              />{" "}
              Claude API
            </label>
          </div>
        </div>
        <div style={{ marginTop: 10 }} className="meta">
          {SAMPLES.map((s) => (
            <a key={s} href="#" onClick={(e) => { e.preventDefault(); setQ(s); ask(s); }}>
              {s}
            </a>
          ))}
        </div>
      </div>

      {loading && <p className="spinner">Retrieving and generating…</p>}
      {error && <div className="card" style={{ borderColor: "#7f1d1d" }}>{error}</div>}

      {result && (
        <div className="card">
          <div className="answer">{renderAnswer(result.answer)}</div>

          <h2>Sources</h2>
          {result.contexts.map((c, i) => (
            <div key={c.id} className="citation">
              <span className="src">[{i + 1}] {c.metadata.article_id} · {c.metadata.section}</span>
              <span className="pill" style={{ marginLeft: 8 }}>{c.score}</span>
              <div className="muted" style={{ marginTop: 4 }}>{c.text}</div>
            </div>
          ))}

          <div className="meta" style={{ marginTop: 14 }}>
            <span>provider: {result.provider}</span>
            <span>model: {result.model}</span>
            <span>latency: {result.latencyMs}ms</span>
            <span>tokens: {result.usage.inputTokens}→{result.usage.outputTokens}</span>
            <span>cost: ${result.costUsd.toFixed(6)}</span>
          </div>

          <FeedbackBar interactionId={interactionId} kind="rag" />
        </div>
      )}
    </div>
  );
}
