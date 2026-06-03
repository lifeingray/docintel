"""Shared embedding model.

One place owns the embedding model so ingestion, search, and eval all produce vectors in
the same space. We use BAAI/bge-small-en-v1.5: small, fast on CPU/MPS, and good at
asymmetric retrieval — which is why queries get a prefix and documents don't.
"""
from __future__ import annotations

import os
from functools import lru_cache

from sentence_transformers import SentenceTransformer

EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-small-en-v1.5")

# bge models are trained to embed search queries with this instruction prefix; passages are
# embedded as-is. Mismatching this hurts recall, so it lives in one place.
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "


@lru_cache(maxsize=1)
def get_model() -> SentenceTransformer:
    return SentenceTransformer(EMBED_MODEL)


def embed_documents(texts: list[str]) -> list[list[float]]:
    vecs = get_model().encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return vecs.tolist()


def embed_query(text: str) -> list[float]:
    vec = get_model().encode(
        QUERY_PREFIX + text, normalize_embeddings=True, show_progress_bar=False
    )
    return vec.tolist()
