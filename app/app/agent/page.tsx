"use client";

import { useState } from "react";

import { FeedbackBar } from "../../components/FeedbackBar";

// The routing taxonomy (Bitext categories) the classifier predicts — offered as correction options.
const CATEGORIES = [
  "ACCOUNT", "CANCEL", "CONTACT", "DELIVERY", "FEEDBACK", "INVOICE",
  "ORDER", "PAYMENT", "REFUND", "SHIPPING", "SUBSCRIPTION",
];

interface ToolCall { id: string; name: string; input: Record<string, unknown> }
interface TraceStep {
  kind: "model" | "tool";
  text?: string;
  toolCalls?: ToolCall[];
  latencyMs?: number;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: unknown;
}
interface AgentResult {
  ticket: string;
  classification: { label: string; confidence: number; source: string } | null;
  citations: { id: string; metadata: { article_id: string; section: string } }[];
  finalReply: string;
  trace: TraceStep[];
  totals: { steps: number; latencyMs: number; costUsd: number; inputTokens: number; outputTokens: number };
  provider: string;
  model: string;
  stoppedReason: string;
}

const SAMPLES = [
  "I was charged twice for my subscription this month and I want my money back!",
  "I can't log into my account — it says I'm locked out after too many tries.",
  "My API key keeps returning a 429 error in production. What's going on?",
  "Do you ship internationally, and how long does it take?",
];

export default function AgentPage() {
  const [ticket, setTicket] = useState("");
  const [provider, setProvider] = useState<"ollama" | "anthropic">("ollama");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AgentResult | null>(null);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function triage(text: string) {
    setLoading(true);
    setError(null);
    setResult(null);
    setInteractionId(null);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticket: text, provider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "request failed");
      setResult(data as AgentResult);
      // Log this interaction so it lands in the review queue (even before it's rated).
      const logged = await fetch("/api/feedback/interaction", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "triage",
          provider: data.provider,
          input: data.ticket,
          output: data.classification?.label ?? "",
          outputDetail: data.finalReply,
          meta: { citations: (data.citations ?? []).map((c: { metadata: { article_id: string } }) => c.metadata.article_id) },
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
      <h1>Agent — Triage &amp; respond</h1>
      <p className="muted">
        The agent autonomously calls tools — classify the ticket, then search the knowledge
        base — and drafts a grounded reply. The full tool-call trace is shown below.
      </p>

      <div className="card">
        <textarea
          rows={3}
          value={ticket}
          placeholder="Paste a support ticket…"
          onChange={(e) => setTicket(e.target.value)}
        />
        <div className="row" style={{ marginTop: 12, justifyContent: "space-between" }}>
          <div className="row" style={{ gap: 14 }}>
            <label className="muted" style={{ fontSize: 13 }}>
              <input type="radio" checked={provider === "ollama"} onChange={() => setProvider("ollama")} /> Local (Ollama)
            </label>
            <label className="muted" style={{ fontSize: 13 }}>
              <input type="radio" checked={provider === "anthropic"} onChange={() => setProvider("anthropic")} /> Claude API
            </label>
          </div>
          <button disabled={loading || !ticket.trim()} onClick={() => triage(ticket.trim())}>
            {loading ? "Triaging…" : "Triage ticket"}
          </button>
        </div>
        <div style={{ marginTop: 10 }} className="meta">
          {SAMPLES.map((s) => (
            <a key={s} href="#" onClick={(e) => { e.preventDefault(); setTicket(s); triage(s); }}>
              {s.length > 42 ? s.slice(0, 42) + "…" : s}
            </a>
          ))}
        </div>
      </div>

      {loading && <p className="spinner">Agent is working — classifying, searching, drafting…</p>}
      {error && <div className="card" style={{ borderColor: "#7f1d1d" }}>{error}</div>}

      {result && (
        <>
          <div className="card">
            <div className="row" style={{ gap: 10, marginBottom: 10 }}>
              <strong>Routing:</strong>
              {result.classification ? (
                <>
                  <span className="pill" style={{ color: "var(--accent)", borderColor: "var(--accent)" }}>
                    {result.classification.label}
                  </span>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {Math.round(result.classification.confidence * 100)}% · {result.classification.source}
                  </span>
                </>
              ) : (
                <span className="muted">not classified</span>
              )}
            </div>
            <h2 style={{ marginTop: 4 }}>Drafted reply</h2>
            <div className="answer">{result.finalReply}</div>

            <FeedbackBar interactionId={interactionId} kind="triage" categories={CATEGORIES} />
          </div>

          <h2>Tool-call trace</h2>
          {result.trace.map((s, i) =>
            s.kind === "model" ? (
              <div key={i} className="citation" style={{ borderLeftColor: "var(--accent)" }}>
                <span className="src">🧠 model</span>{" "}
                {s.toolCalls && s.toolCalls.length > 0 ? (
                  <span className="muted">
                    decided to call: {s.toolCalls.map((t) => t.name).join(", ")}
                  </span>
                ) : (
                  <span className="muted">produced final reply</span>
                )}
                {s.text ? <div className="muted" style={{ marginTop: 4 }}>{s.text.slice(0, 200)}{s.text.length > 200 ? "…" : ""}</div> : null}
              </div>
            ) : (
              <div key={i} className="citation" style={{ borderLeftColor: "var(--good)" }}>
                <span className="src" style={{ color: "var(--good)" }}>🔧 {s.toolName}</span>{" "}
                <span className="muted">{JSON.stringify(s.toolInput)}</span>
                <div className="muted" style={{ marginTop: 4, fontSize: 12.5 }}>
                  → {Array.isArray(s.toolOutput) ? `${s.toolOutput.length} excerpt(s): ${(s.toolOutput as { metadata: { article_id: string } }[]).map((h) => h.metadata.article_id).join(", ")}` : JSON.stringify(s.toolOutput)}
                </div>
              </div>
            ),
          )}

          <div className="meta" style={{ marginTop: 14 }}>
            <span>provider: {result.provider}</span>
            <span>model: {result.model}</span>
            <span>steps: {result.totals.steps}</span>
            <span>latency: {result.totals.latencyMs}ms</span>
            <span>tokens: {result.totals.inputTokens}→{result.totals.outputTokens}</span>
            <span>cost: ${result.totals.costUsd.toFixed(6)}</span>
            <span>stopped: {result.stoppedReason}</span>
          </div>
        </>
      )}
    </div>
  );
}
