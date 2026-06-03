# DocIntel — Enterprise Document-Intelligence Showcase

A small, end-to-end **document-intelligence system** for enterprise support operations:
ingest a knowledge base + support tickets, answer questions with grounded citations,
triage and draft replies with an agent, classify tickets with a model I trained, and
**measure all of it** with an eval + observability layer.

It is built as **one system, not four demos** — each module plugs into the next — and is
documented with the decision records a technical leader would expect (`/docs`).

> **Why this repo exists.** It's a hands-on competency showcase: a working artifact behind
> each claim below, plus the *why* behind each architectural choice.

## What it demonstrates

| Module | Claim it backs | Where |
|---|---|---|
| **RAG** | Retrieval-augmented Q&A over private docs, with citations + grounding | `ml/`, `app/chat` |
| **Agent** | A tool-calling agent that triages a ticket → retrieves → drafts a grounded reply (+ an MCP server) | `app/lib/agent`, `app/mcp` |
| **Trained model** | A supervised ticket classifier trained from raw data — splits, baseline, metrics, error analysis | `ml/train` |
| **Evals / Observability** | Golden sets, LLM-as-judge + deterministic scorers, cost/latency, regression tracking, local-vs-frontier comparison | `evals/`, `app/evals` |
| **Decision records** | Build-vs-buy, model strategy, cost frontier, risk surface | `docs/` |

## Architecture

A deliberate **polyglot split** that mirrors how real teams divide the work:

```
        ┌──────────────────────────┐         ┌───────────────────────────┐
        │  app/  (TypeScript)      │  HTTP   │  ml/  (Python + FastAPI)  │
        │  Next.js UI + agent loop ├────────►│  embeddings · vector DB   │
        │  provider abstraction    │ /search │  trained classifier       │
        │  (Ollama | Claude API)   │/classify│  eval scorers             │
        └──────────────────────────┘         └───────────────────────────┘
                    │                                      │
                    └─────────────► evals/ ◄───────────────┘
                         golden sets + runner → results JSON → dashboard
```

- **Python owns the data/ML plane:** ingestion, embeddings, vector store, the trained
  classifier, and eval scoring.
- **TypeScript owns the app/agent plane:** the UI, the tool-calling loop, the provider
  abstraction, and the observability dashboard.
- They talk over a small local HTTP API.

## Model strategy

Local-first, with a frontier path for comparison:

- **Default:** [Ollama](https://ollama.com) running `llama3.1:8b` locally — free, private.
- **Frontier:** Anthropic **Claude API** (set `LLM_PROVIDER=anthropic`) for quality and for
  the **local-vs-frontier cost/quality comparison** the eval module reports.
- **Embeddings + vector store:** 100% local (`sentence-transformers` + Chroma).

Everything is swappable behind `app/lib/providers/`.

## Quickstart

```bash
# 0. Prereqs: Node 20+, Python 3.12, Ollama. See docs/SETUP.md.
cp .env.example .env            # fill in ANTHROPIC_API_KEY if using the frontier path

# 1. ML/data plane (Python)
cd ml && python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python ingest.py               # builds the local vector store
uvicorn api:app --reload       # serves /search and /classify on :8000

# 2. App/agent plane (TypeScript)
cd ../app && npm install && npm run dev   # http://localhost:3000

# 3. Smoke test the whole toolchain
npm run smoke                  # checks Ollama, embeddings, and (optional) Claude API
```

Full setup, including model pull and the corpus download, is in [docs/SETUP.md](docs/SETUP.md).

## Status

Built in phases — see [the plan](.) and `/docs` for current state. This is a learning /
portfolio artifact, **not production**; each module includes an
[`if-this-were-production`](docs/if-this-were-production.md) note on what would change at scale.
