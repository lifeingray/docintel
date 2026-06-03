# ADR-0003 — Evaluation strategy: what "good" means and how we measure it

- **Status:** Accepted
- **Date:** 2026-06-03

## Context

The eval layer is the highest-value part of this showcase for a leadership audience: it's
how you de-risk shipping AI, and it's the discipline most teams do badly or skip. It needs
to measure quality, cost, and latency, catch regressions, and support the
local-vs-frontier comparison from [ADR-0002](ADR-0002-model-strategy.md).

## Decision

Evaluate against **hand-curated golden sets** with a layered scorer design:

### 1. Deterministic scorers (cheap, objective, run every time)
- **Retrieval hit-rate:** did the expected source chunk appear in the top-k? (RAG)
- **Citation present / valid:** does the answer cite a real retrieved chunk? (anti-hallucination)
- **Routing accuracy / macro-F1:** does the classifier/agent route the ticket to the right
  queue vs the golden label? (triage)
- **Cost & latency:** tokens × price, wall-clock, per call.

### 2. LLM-as-judge (for things rubrics can't capture)
- **Faithfulness / groundedness:** is every claim in the answer supported by the retrieved
  context? Judge returns a 1–5 score + a one-line justification.
- Run with a **fixed judge model and a versioned rubric** so scores are comparable across
  runs; the judge prompt lives in the repo.

### Guardrails on the methodology
- **Golden sets are versioned in-repo** (`evals/golden/`) and small enough to read.
- Every result row records `{module, provider, model, prompt_version, scores, cost, latency}`
  so a score change is always attributable.
- A **regression view** diffs the latest run against the previous one; an intentional prompt
  regression must show up as a score drop (this is itself a test of the harness).

## Why not a framework (RAGAS / DeepEval / etc.)?

For a showcase, a transparent ~200-line runner is more legible than a framework's
abstractions, and writing the scorers *is* the competency being demonstrated. A production
system would likely adopt one — noted in [if-this-were-production](if-this-were-production.md).

## Consequences

- The judge is a cost center, so judge calls are counted against `MAX_EVAL_SPEND_USD`.
- LLM-as-judge is noisy: we keep judged dimensions few, pair them with deterministic anchors,
  and never report a judge score without the deterministic scores beside it.
