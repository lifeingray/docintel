# Setup

Tested on macOS (Apple Silicon). Adjust paths for other platforms.

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node | 20+ | `brew install node` |
| Python | 3.12 | `brew install python@3.12` |
| Ollama | latest | `brew install ollama` |

## 1. Local model (Ollama)

```bash
ollama serve &                 # start the daemon (or run the Ollama app)
ollama pull llama3.1:8b        # ~5 GB, tool-calling capable
ollama run llama3.1:8b "hi"    # sanity check
```

## 2. Environment

```bash
cp .env.example .env
```

To use the **frontier path**, set `ANTHROPIC_API_KEY` in `.env`.
- Get the key at <https://console.anthropic.com> → **API Keys**.
- **Verify your $75 is API credit:** Console → **Billing** → **Credits**. A Claude.ai Pro
  subscription is *not* API access and won't work here.
- Optionally set a low hard cap under Console → **Billing → Limits**.

## 3. ML / data plane (Python)

```bash
cd ml
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python ingest.py               # downloads the corpus, builds the local vector store
uvicorn api:app --reload       # serves /search and /classify on :8000
```

## 4. App / agent plane (TypeScript)

```bash
cd app
npm install
npm run dev                    # http://localhost:3000
```

## 5. Verify the toolchain

```bash
cd app && npm run smoke        # checks Ollama, embeddings (via ML API), and Claude (if keyed)
```

## Corpus

The default corpus is a public customer-support intent dataset plus a small hand-built
knowledge base under `data/`. `python ingest.py` handles the download and chunking. To swap
corpora (e.g. to CUAD contracts), see comments in `ml/ingest.py`.
