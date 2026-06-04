# DocIntel — common workflows. Run `make help` for the list.
# Requires: Python 3.12, Node 20+, Ollama (see README / docs/SETUP.md).

PY := ./.venv/bin/python
OLLAMA_MODEL ?= llama3.1:8b

.DEFAULT_GOAL := help
.PHONY: help setup setup-py setup-app model env ingest train serve dev mcp smoke eval test test-py test-ts typecheck clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

setup: setup-py setup-app model env ## Full first-time setup (deps, model, .env)
	@echo "\nSetup complete. Next: 'make ingest' then 'make serve' (in one terminal) and 'make dev' (in another)."

setup-py: ## Create the Python venv and install ML deps
	cd ml && python3.12 -m venv .venv && ./.venv/bin/pip install -U pip -q && ./.venv/bin/pip install -r requirements.txt

setup-app: ## Install the Node/Next.js app deps
	cd app && npm install

model: ## Pull the local LLM via Ollama
	ollama pull $(OLLAMA_MODEL)

env: ## Create .env from the template if missing
	@test -f .env || (cp .env.example .env && echo "Created .env — add ANTHROPIC_API_KEY to use the Claude path.")

ingest: ## Build the vector store from data/kb/*.md
	cd ml && $(PY) ingest.py

train: ## Train the ticket classifier (folds in any feedback)
	cd ml && $(PY) train/train_classifier.py

serve: ## Run the Python ML API (:8000)
	cd ml && ./.venv/bin/uvicorn api:app --reload

dev: ## Run the Next.js app (:3000)
	cd app && npm run dev

mcp: ## Run the MCP server (stdio)
	cd app && npm run mcp

smoke: ## Verify the toolchain (Ollama + ML API + Claude if keyed)
	cd app && npm run smoke

eval: ## Run the eval suite against the golden sets
	cd app && npm run eval

test: test-py test-ts ## Run all tests

test-py: ## Run Python tests (pytest)
	cd ml && $(PY) -m pytest

test-ts: ## Run TypeScript tests (vitest)
	cd app && npm test

typecheck: ## Typecheck the TypeScript app
	cd app && npm run typecheck

clean: ## Remove generated artifacts (store, model, results) — keeps source & KB
	rm -rf ml/store ml/artifacts evals/results/run-*.json app/.next
	@echo "Cleaned. Re-run 'make ingest' and 'make train' to regenerate."
