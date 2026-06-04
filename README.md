# DocIntel

A small, **local-first document-intelligence toolkit** for support operations — and a working
reference for the patterns every team building grounded LLM features has to get right:
retrieval-augmented answers, a tool-calling agent, a trained classifier, an evaluation harness,
and a feedback flywheel that turns usage into a measurably better model.

It runs entirely on a laptop with a local model (Ollama), and can use the Anthropic Claude API
when you want frontier quality or a cost/quality comparison. Nothing here requires the cloud.

> **Who this is for.** Engineers who need to build "answer questions / take actions over our own
> documents, without the model making things up" and want a concrete, end-to-end example to learn
> from, copy, and extend — not a framework to adopt.

---

## Contents
- [What problem this solves](#what-problem-this-solves)
- [The concepts (read this first)](#the-concepts-read-this-first)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Running it](#running-it)
- [The interfaces](#the-interfaces)
- [Local vs cloud models](#local-vs-cloud-models)
- [Training & the feedback flywheel](#training--the-feedback-flywheel)
- [Evaluation](#evaluation)
- [How to extend it](#how-to-extend-it)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)

---

## What problem this solves

You have a body of knowledge (support articles, policies, tickets) and you want software that can
**answer questions about it accurately, route and act on requests, and get better over time** —
without hallucinating. That's deceptively hard: an LLM on its own will confidently invent answers,
can't take multi-step actions safely, and has no notion of "did this actually get better?"

DocIntel shows the four pieces that solve it, wired together as one system:

1. **Retrieval (RAG)** keeps answers grounded in *your* documents, with citations.
2. **An agent** turns a request into actions (classify → look up → draft a reply).
3. **A trained classifier** routes/labels at scale.
4. **Evals + a feedback flywheel** measure quality and improve it from real usage.

---

## The concepts (read this first)

If your team is new to these, this is the 5-minute mental model. Each maps to a page in the app.

### Retrieval-Augmented Generation (RAG) — the **Chat** page
The model answers **only** from text we retrieved from the knowledge base, and **cites** it. We
embed every KB chunk into vectors, find the chunks most similar to the question, put them in the
prompt, and instruct the model: *"answer only from these; if it's not here, say so."* This is why
it can refuse "what's the capital of France?" even though it obviously knows — the facts come from
**the documents, not the model.** RAG improves by improving **content and retrieval**, not by
training.

### Agents — the **Agent** page
An agent is an LLM in a **loop with tools**. Given a ticket, it decides to call `classify_ticket`,
then `search_kb` (sometimes more than once), then writes a grounded reply. It's a *superset of
RAG* — RAG search is one of its tools. The app shows the full tool-call **trace** so the reasoning
is legible, not magic.

### A trained classifier — powers the agent's routing
A classic supervised model (TF-IDF + logistic regression) trained on labelled tickets to predict a
routing category. This is the part you actually **train**. It's served behind an API and used as
the agent's `classify` tool. (Until trained, a keyword heuristic stands in, so everything runs.)

### Evals — the **Evals** page
You can't improve what you don't measure. We keep small, hand-curated **golden sets** and score the
real pipelines against them: deterministic checks (did we retrieve the right doc? is the citation
valid? did it refuse correctly? is routing right?) plus an **LLM-as-judge** for faithfulness, with
cost and latency tracked per run and a regression view across runs.

### The feedback flywheel — the **Feedback** page
The loop that makes the system compound: every interaction is logged for review; you rate it
(👍/👎, with a correction); rated feedback is **promoted** into training data (classifier) or new
eval cases (RAG); you retrain / fix knowledge; and the eval confirms it got better. Usage →
feedback → better system → repeat.

---

## Architecture

A deliberate **polyglot split** that mirrors how real teams divide this work — Python owns the
data/ML, TypeScript owns the app/agent — talking over a small local HTTP API.

```
        ┌──────────────────────────┐         ┌───────────────────────────┐
        │  app/  (TypeScript)      │  HTTP   │  ml/  (Python + FastAPI)  │
        │  Next.js UI + agent loop ├────────►│  embeddings · vector DB   │
        │  provider abstraction    │ /search │  trained classifier       │
        │  (Ollama | Claude API)   │/classify│  eval scorers             │
        └──────────────────────────┘         └───────────────────────────┘
                    │  feedback (jsonl)  ·  eval results (json)
                    ▼
              data/ + evals/ on disk
```

- **`ml/`** — ingestion, embeddings (`sentence-transformers`), the Chroma vector store, the trained
  classifier, eval scorers. Exposes `GET /search` and `POST /classify` (FastAPI, port 8000).
- **`app/`** — the Next.js UI, the agent tool-loop, the LLM provider abstraction, the eval runner,
  and the feedback flywheel (port 3000).

The design rationale lives in [`docs/`](docs/) (architecture decision records).

---

## Prerequisites

| Tool | Version | Install (macOS) |
|---|---|---|
| Python | 3.12 | `brew install python@3.12` |
| Node | 20+ | `brew install node` |
| Ollama | latest | `brew install --cask ollama-app` (see [Troubleshooting](#troubleshooting)) |
| make | any | preinstalled |

---

## Setup

```bash
make setup        # venv + Python deps, npm install, pull the local model, create .env
make ingest       # build the vector store from data/kb/*.md
make train        # train the ticket classifier (optional — a heuristic works until you do)
```

`make setup` is the one-shot. If you prefer to see the steps, run `make help` and the individual
targets (`setup-py`, `setup-app`, `model`, `env`). Full manual instructions are in
[`docs/SETUP.md`](docs/SETUP.md).

To use the **Claude API** path, put an API key in `.env` (`ANTHROPIC_API_KEY=sk-ant-...`). It's
optional — everything works local-only without it.

---

## Running it

Two services, two terminals:

```bash
make serve        # terminal 1 — Python ML API on :8000
make dev          # terminal 2 — Next.js app on :3000  →  open http://localhost:3000
```

Sanity-check the whole toolchain at any time:

```bash
make smoke        # checks Ollama, the ML API, retrieval, and Claude (if keyed)
```

---

## The interfaces

### Web pages (`http://localhost:3000`)
| Page | What it does |
|---|---|
| **/chat** | RAG Q&A over the KB. Grounded answers with citations; honestly refuses off-topic questions. Toggle Local/Claude. |
| **/agent** | Paste a ticket → the agent classifies, searches the KB, drafts a grounded reply, and shows the tool-call trace. |
| **/evals** | Golden-set scores, cost & latency, and a regression delta vs the previous run. |
| **/feedback** | The review queue: every interaction lands here to be rated; promote rated feedback to training/eval. |

### HTTP APIs
**Python ML plane (`:8000`)** — the integration seam:
- `GET /search?q=...&k=4` → top-k KB chunks with similarity scores
- `POST /classify {"text": "..."}` → `{label, confidence, source}`
- `GET /health`

**Next app plane (`:3000`)** — used by the UI:
- `POST /api/chat` (RAG), `POST /api/agent` (agent)
- `POST /api/feedback/interaction`, `/api/feedback/rate`, `/api/feedback/promote`, `/api/feedback/promote-rag`
- `GET /api/evals`

### MCP server
The KB tools are also exposed over the **Model Context Protocol**, so any MCP client (Claude
Desktop, Claude Code) can use them: `make mcp`. Setup in [`app/mcp/README.md`](app/mcp/README.md).

---

## Local vs cloud models

One **provider abstraction** ([`app/lib/providers/`](app/lib/providers/)) backs everything, so
switching is a config change. Embeddings and the vector store are **always local and free** — only
generation/agent/judge calls can use a provider.

| | Local (Ollama) | Cloud (Claude API) |
|---|---|---|
| Cost | free | per-token (logged per call) |
| Privacy | fully on-device | sent to Anthropic |
| Quality | good (8B) | frontier |
| Tool-calling | works, with a tolerant parser fallback for smaller models | robust |

**How to choose it:**
- **Per request in the UI:** the Local / Claude radio on the Chat and Agent pages.
- **Default for everything:** set `LLM_PROVIDER=ollama` or `anthropic` in `.env`.
- **In the eval:** it runs *both* if a key is present and reports the **cost/quality delta** — the
  honest way to make a build-vs-buy call.

Rules of thumb: prototype and run high-volume/eval loops on **local**; reach for **Claude** when
answer quality matters or to benchmark how far behind the local model is. Configure model IDs with
`OLLAMA_MODEL` / `ANTHROPIC_MODEL` in `.env`.

---

## Training & the feedback flywheel

### Train the classifier
```bash
make train        # ml/train/train_classifier.py: split → baseline → model → metrics → save
```
It loads labelled tickets, trains TF-IDF + logistic regression, prints a baseline comparison and
per-class metrics, saves `ml/artifacts/classifier.joblib`, and writes a confusion matrix. The
narrated version with charts and error analysis is the notebook
[`ml/train/train_classifier.ipynb`](ml/train/train_classifier.ipynb).

The serving layer loads the artifact automatically — **restart the ML API after training** to pick
up a new model.

### The flywheel (capture → promote → retrain → measure)
1. Use **/chat** and **/agent**; each interaction lands in **/feedback → Needs review**.
2. Rate it. A 👎 on a ticket lets you pick the correct category.
3. On **/feedback**, **Promote triage → training data** (writes `data/feedback_tickets.csv`).
4. `make train` (feedback rows are folded in, **upweighted** as the real-world distribution),
   restart the ML API, then `make eval`.
5. **/evals** shows the delta. For RAG, **Promote RAG → eval golden** instead: a flagged gap shows
   as a failing case until you add a KB article and re-ingest.

The integrity rule: **eval golden sets are never promoted into training** — improvement on them is
real generalization, not leakage. Details in [`docs/ADR-0004-feedback-flywheel.md`](docs/ADR-0004-feedback-flywheel.md).

---

## Evaluation

```bash
make eval         # scores the real pipelines against evals/golden/*.json
```
- **Golden sets:** [`evals/golden/rag.json`](evals/golden/rag.json) (Q&A, with expected sources or
  expected refusal) and [`evals/golden/triage.json`](evals/golden/triage.json) (tickets → category).
- **Scorers:** deterministic (retrieval hit-rate, citation validity, refusal correctness, routing
  accuracy / macro-F1) + LLM-as-judge faithfulness. Cost and latency are recorded per run.
- Results are written to `evals/results/` and rendered on **/evals** with a regression delta.

> ⚠️ A near-perfect score can be a red flag, not a win — usually it means the data is too easy or
> you're leaking. The eval here is deliberately built to expose that (the classifier scores ~100%
> on its templated training data but ~82% on realistically-phrased golden tickets).

---

## How to extend it

| Goal | Do this |
|---|---|
| **Add knowledge** | Drop a markdown file in [`data/kb/`](data/kb/) (copy an existing one's header format), then `make ingest`. |
| **Add an agent tool** | Add a definition + executor in [`app/lib/agent/tools.ts`](app/lib/agent/tools.ts); it's picked up by the loop automatically. |
| **Add an eval case** | Append to `evals/golden/*.json`, or use the **Promote** buttons on /feedback. |
| **Swap the corpus / taxonomy** | Point `ml/train/train_classifier.py` at your dataset; update the category list in [`app/app/agent/page.tsx`](app/app/agent/page.tsx). For contracts/other docs, adjust `parse_article` in [`ml/ingest.py`](ml/ingest.py). |
| **Add a model provider** | Implement the `Provider` interface in `app/lib/providers/` and register it in `index.ts`. |
| **Tune retrieval** | Chunking lives in `ml/ingest.py`; the embedding model is `EMBED_MODEL` in `.env`; `k` is a `/search` param. |

---

## Testing

```bash
make test         # runs both suites
make test-py      # pytest — chunking, classifier contract, model contract, the HTTP API
make test-ts      # vitest — provider serialization, eval scorers, the agent tool-call parser
make typecheck    # tsc --noEmit
```
The tests focus on the tricky, breakable logic (provider message formats, the small-model
tool-call recovery parser, the scorers, chunking) — the things you're most likely to break while
extending it. They're fast and need no running services or network.

---

## Project layout

```
ai-showcase/
├── Makefile                  # every common workflow (make help)
├── README.md                 # you are here
├── docs/                     # architecture decision records + setup + "if this were production"
├── data/kb/                  # the knowledge base (markdown) — RAG reads this
├── ml/                       # Python data/ML plane (FastAPI :8000)
│   ├── ingest.py store.py embedder.py   # retrieval pipeline
│   ├── classifier.py api.py             # serving
│   ├── train/                           # training script + notebook artifact
│   └── tests/                           # pytest
├── app/                      # TypeScript app/agent plane (Next.js :3000)
│   ├── lib/providers/        # Ollama | Claude abstraction
│   ├── lib/agent/            # tool-calling loop + tools
│   ├── lib/rag.ts mlClient.ts feedback.ts
│   ├── app/                  # pages (chat, agent, evals, feedback) + API routes
│   ├── mcp/                  # MCP server
│   └── tests/                # vitest
└── evals/golden/             # eval golden sets (results land in evals/results/)
```

---

## Troubleshooting

- **Ollama: "llama-server binary not found".** The Homebrew *formula* ships without the runner.
  Use the **cask**: `brew uninstall ollama; brew install --cask ollama-app`, then `open -a Ollama`
  (first launch takes ~10s). Models in `~/.ollama` persist.
- **Classifier changes don't show up.** The API caches the loaded model — **restart `make serve`**
  after `make train`.
- **`/search` or `/health` says 0 chunks / degraded.** Run `make ingest`.
- **Claude path errors.** Confirm `ANTHROPIC_API_KEY` is an **API** key (console.anthropic.com),
  not a Claude.ai subscription. The eval/agent need programmatic API access.
- **Ports busy.** ML API is `:8000`, app is `:3000`. Stop stragglers: `pkill -f "uvicorn api:app"`.
- **`make setup` Python error.** Ensure `python3.12` is on your PATH (`brew install python@3.12`).

---

Built as a learning/reference system — **not production**. Each module has an
[`if-this-were-production`](docs/if-this-were-production.md) note on what would change at scale.
