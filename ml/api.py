"""ML/data-plane HTTP API.

The integration seam between the Python ML plane and the TypeScript app plane. Deliberately
tiny: retrieval and classification only. Everything stateful (vector store, model artifact)
lives on disk and is loaded lazily on first request.
"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Query
from pydantic import BaseModel

import classifier
from store import get_collection, search

_collection = None


def collection():
    global _collection
    if _collection is None:
        _collection = get_collection()
    return _collection


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warm the embedding model + collection so the first user request isn't slow.
    try:
        collection().count()
    except Exception:
        pass
    yield


app = FastAPI(title="DocIntel ML API", version="0.1.0", lifespan=lifespan)


class SearchHit(BaseModel):
    id: str
    text: str
    metadata: dict
    score: float


class SearchResponse(BaseModel):
    query: str
    hits: list[SearchHit]


@app.get("/health")
def health():
    try:
        n = collection().count()
        return {"status": "ok", "chunks_indexed": n}
    except Exception as e:
        return {"status": "degraded", "error": str(e)}


@app.get("/search", response_model=SearchResponse)
def search_endpoint(q: str = Query(..., min_length=1), k: int = Query(4, ge=1, le=10)):
    return {"query": q, "hits": search(collection(), q, k=k)}


class ClassifyRequest(BaseModel):
    text: str


class ClassifyResponse(BaseModel):
    label: str
    confidence: float
    source: str  # "trained-model" | "heuristic"


@app.post("/classify", response_model=ClassifyResponse)
def classify_endpoint(req: ClassifyRequest):
    return classifier.classify(req.text)
