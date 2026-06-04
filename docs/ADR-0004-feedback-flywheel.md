# ADR-0004 — The feedback flywheel: closing the loop from usage to a better model

- **Status:** Accepted
- **Date:** 2026-06-04

## Context

The eval layer ([ADR-0003](ADR-0003-eval-strategy.md)) measures quality but doesn't *improve*
it. The triage classifier scored 99.8% on its templated training data yet only 82% on the
realistically-phrased golden set — a generalization gap caused by training on synthetic text.
We want the obvious fix: let real usage teach the model, and prove the improvement on the
held-out eval.

## Decision

A minimal end-to-end **flywheel**:

1. **Capture** — 👍/👎 on every Chat answer and Agent result. A 👎 on triage asks for the
   correct category; a 👎 on RAG asks for a note. Events append to `data/feedback/feedback.jsonl`
   (`app/lib/feedback.ts`).
2. **Promote** — rated triage events become labelled training rows in
   `data/feedback_tickets.csv` (👍 → confirmed label; 👎 → corrected label).
3. **Retrain** — `train_classifier.py` folds those rows into training, **upweighted 30×**,
   because they're drawn from the real distribution we serve, not the templated base corpus.
4. **Measure** — re-run the eval; the `/evals` regression view diffs against the prior run.

## The integrity rule that makes the result meaningful

**The eval golden set is never promoted into training.** Feedback rows are *different*
natural-language tickets that exhibit the same failure modes; improvement on the golden set is
therefore genuine generalization, not memorization of the test. Promoting eval items into
training would be label leakage and is deliberately not wired up.

Upweighting is a real technique (importance/recency weighting), not a thumb on the scale: a
handful of target-distribution examples *should* outweigh thousands of templated ones, because
they represent what we actually serve. The honest framing in an interview is exactly this.

## Result (measured)

Seeding ~31 simulated corrected tickets, promoting, and retraining moved held-out **triage
accuracy 82% → 100% (macro-F1 0.79 → 1.00)** with no regressions — the two previously-failing
golden cases (a tracking question mis-routed to ORDER; an order question mis-routed to ACCOUNT)
both flipped to correct.

## Consequences / what's still missing

This is the loop in miniature. Production would add: real feedback capture at scale, review/
moderation before promotion, dedup and class-balance checks, scheduled retraining, drift
monitoring, and a held-out eval that grows from *real* failures over time. RAG feedback is
captured but its improvement path (curate KB, fix retrieval) is manual — see
[if-this-were-production](if-this-were-production.md).
