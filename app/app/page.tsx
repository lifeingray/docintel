import Link from "next/link";

export default function Home() {
  return (
    <div>
      <h1>DocIntel</h1>
      <p className="muted">
        An enterprise document-intelligence system — built as one pipeline across four
        competencies. Local-first (Ollama), with an opt-in Claude API path for comparison.
      </p>

      <Link href="/chat" className="tile">
        <h3>Chat — Retrieval-augmented Q&A</h3>
        <p>Ask about the support knowledge base. Answers are grounded with inline citations.</p>
      </Link>

      <Link href="/agent" className="tile">
        <h3>Agent — Triage &amp; respond</h3>
        <p>Drop in a support ticket. The agent classifies it, retrieves context, and drafts a grounded reply — with a full tool-call trace.</p>
      </Link>

      <Link href="/evals" className="tile">
        <h3>Evals — Observability</h3>
        <p>Golden-set scores, cost &amp; latency, and a local-vs-frontier comparison.</p>
      </Link>

      <h2>How it&apos;s built</h2>
      <p className="muted">
        Python owns the data/ML plane (embeddings, vector store, the trained classifier);
        TypeScript owns the app/agent plane. They talk over a small local HTTP API. See{" "}
        <code>/docs</code> for the decision records.
      </p>
    </div>
  );
}
