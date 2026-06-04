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

## Two loops, because RAG and the classifier improve differently

The key mental model: **you don't retrain your way to better RAG.** So there are two distinct
loops sharing one capture mechanism:

- **Triage (a trained model):** reviewed feedback → training data → retrain. Improvement =
  *better data*. (82% → 100%, above.)
- **RAG (retrieval + content):** a reviewed question is promoted into the eval golden set as an
  "answerable" case (`promoteRagToGolden`). It then shows as a **failing** case until the gap is
  closed by adding a KB article / improving retrieval and re-ingesting. Improvement =
  *better knowledge*, not training.

Demonstrated: flagging "Do you offer student discounts?" promoted it to the golden set, where it
failed (the system correctly refused — no KB coverage), dropping RAG citation-validity to 92%.
Adding `data/kb/discounts-and-promotions.md` and re-ingesting flipped it to a cited answer and
restored 100%. Same capture → measure → improve loop, different improvement lever.

## Interactions are logged, not just ratings

Every Chat/Agent interaction is logged as **pending** the moment it happens, so it lands in a
review queue for a human to read and rate — rather than only capturing the ones a user
volunteers a rating on. Rating moves it to *reviewed*. This is what a labelling/triage console
looks like in miniature.

## What's still missing (production)

Real feedback capture at scale, review/moderation before promotion, dedup and class-balance
checks, scheduled retraining, drift monitoring, and "cited but wrong" detection (the
deterministic RAG scorer can't catch a confidently-wrong-but-cited answer — that needs the
judge or the human signal). See [if-this-were-production](if-this-were-production.md).
