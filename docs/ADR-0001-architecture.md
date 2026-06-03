# ADR-0001 — System architecture: a polyglot, local-first document-intelligence system

- **Status:** Accepted
- **Date:** 2026-06-03
- **Context owner:** Jesse Gray

## Context

DocIntel needs to demonstrate four competencies — retrieval (RAG), agents, a trained
model, and evaluation — as **one coherent system**, runnable on a single laptop
(Apple M3 Pro / 18 GB), at near-zero cost, and legible to a technical hiring panel.

The interesting design tension: the modern AI app layer is most ergonomic in
TypeScript (streaming UIs, agent loops, MCP), while the ML/data layer is most credible and
best-supported in Python (sentence-transformers, scikit-learn, the notebook as an artifact).

## Decision

Split the system along the seam real teams use:

- **Python owns the data/ML plane** (`ml/`): ingestion, chunking, embeddings, vector store,
  the trained classifier, and eval scoring. Exposed as a small **FastAPI** service
  (`/search`, `/classify`).
- **TypeScript owns the app/agent plane** (`app/`): the Next.js UI, the tool-calling agent
  loop, the provider abstraction, and the observability dashboard.
- The two planes communicate over **local HTTP**. The vector store and model artifacts live
  on disk under `ml/`.

## Why not a single language?

- **All-Python** (e.g. Streamlit + LangChain): faster to wire, but the agent/UI story is
  weaker and it hides the polyglot-integration competency that real orgs run.
- **All-TypeScript:** the app layer is great, but "I trained a model" is far more credible
  as a scikit-learn notebook than as a JS port, and the Python ML ecosystem is the industry
  default. Training in TS would be a tell.
- **Polyglot over HTTP** costs one extra process and a thin client, and in exchange shows
  service-boundary thinking, a clean contract between planes, and authentic tooling on each
  side. For a leadership showcase that tradeoff is clearly worth it.

## Consequences

- Two runtimes to start (`uvicorn` + `next dev`); a `smoke` script verifies both.
- The HTTP contract (`/search`, `/classify`) is the integration point and must stay stable —
  it's also where we'd put auth, rate-limits, and tracing in production
  (see [if-this-were-production](if-this-were-production.md)).
- Local-first means no managed vector DB or hosted inference is required to run the demo;
  the frontier path (Claude API) is opt-in (see [ADR-0002](ADR-0002-model-strategy.md)).
