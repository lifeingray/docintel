# If this were production

DocIntel is a learning/portfolio artifact, intentionally scoped to a laptop. This note
records what would change at scale — the gap between a credible prototype and a shipped
system — because knowing that gap is the point of the exercise.

## RAG
- **Vector store:** swap on-disk Chroma for a managed/replicated store (pgvector, Pinecone,
  Turbopuffer) with backups and an ANN index tuned for recall@k at the corpus size.
- **Ingestion:** incremental + idempotent (content-hash dedup), document ACLs carried into
  retrieval so answers respect who's allowed to see what, and a re-embedding job when the
  embedding model changes.
- **Quality:** hybrid retrieval (BM25 + dense) and a reranker; chunking tuned per doc type.

## Agent
- **Boundaries:** every tool call authorized + rate-limited; the agent runs with least
  privilege and a hard step/loop budget.
- **Safety:** prompt-injection defenses on retrieved content (it's untrusted input),
  PII redaction on inputs/outputs, and human-in-the-loop before any external action
  (sending a reply, closing a ticket).
- **Reliability:** idempotency keys, retries with backoff, and a dead-letter path.

## Trained model
- **Lifecycle:** a feature/label pipeline, a model registry with versioned artifacts,
  scheduled retraining, and **drift monitoring** on inputs and predictions.
- **Serving:** the classifier behind a versioned endpoint with shadow/canary deploys; roll
  back on metric regression.

## Evals & observability
- **Continuous:** evals run in CI on every prompt/model change and block merges on regression;
  online metrics (thumbs, deflection rate, escalations) feed back into the golden set.
- **Tracing:** full request tracing (OpenTelemetry) with token/cost attribution per tenant;
  a framework (RAGAS/DeepEval/Braintrust) likely replaces the hand-rolled runner.

## Cross-cutting
- Secrets in a manager (not `.env`), authN/Z on both planes, per-tenant cost budgets and
  alerting, and a model-fallback chain (frontier → cheaper → local) on outage or budget.
