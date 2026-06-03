# ADR-0002 — Model strategy: local-first with an opt-in frontier path

- **Status:** Accepted
- **Date:** 2026-06-03

## Context

The system needs an LLM for three jobs: generating grounded RAG answers, driving the
agent's reasoning/tool-calls, and acting as the **judge** in the eval layer. We want
near-zero cost, privacy by default, and the ability to make a credible **build-vs-buy**
argument — not just assert one.

Constraints: runs on an 18 GB laptop; a fixed **$75 Anthropic API credit** is available;
a Claude.ai Pro subscription is **not** API access and can't drive an agent programmatically.

## Decision

A **provider abstraction** (`app/lib/providers/`) with two interchangeable backends, chosen
by `LLM_PROVIDER`:

1. **`ollama` (default):** `llama3.1:8b`, quantized, local. Free, private, supports
   tool-calling. This is what the demo runs out of the box.
2. **`anthropic`:** Claude API, funded by the $75 credit, with a soft spend guard
   (`MAX_EVAL_SPEND_USD`) in the eval runner on top of a console-side cap.

**Embeddings and the vector store are always local** (`sentence-transformers` + Chroma) —
retrieval cost is structurally zero, so there's no reason to pay for it.

## Why this shape

- **Local default** keeps the barrier to running the repo at zero and keeps data on-device —
  the right default for an internal-docs system.
- **A real frontier path, not a mock,** is what makes the build-vs-buy argument honest: the
  eval layer runs the *same* pipeline on both backends and reports the **cost/quality delta**
  (see [ADR-0003](ADR-0003-eval-strategy.md)). That comparison — not a vendor preference — is
  the deliverable.
- **One interface, two backends** is also the production-hedging pattern: it's how you avoid
  single-vendor lock-in and fail over between models.

## Consequences

- A small adapter per provider; the agent/RAG code is provider-agnostic.
- Token **cost and latency are logged per call** so the comparison is data, not vibes.
- Model IDs are pinned in `.env` (`OLLAMA_MODEL`, `ANTHROPIC_MODEL`) so a model swap is a
  config change, and so eval results are attributable to a specific model version.
