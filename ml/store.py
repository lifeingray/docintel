"""On-disk vector store (Chroma).

Thin wrapper so the rest of the code never touches Chroma directly. We pass embeddings in
explicitly (rather than letting Chroma embed) so the asymmetric query/document prefixing in
embedder.py is always applied correctly. Cosine space because our vectors are normalized.
"""
from __future__ import annotations

from pathlib import Path

import chromadb
from chromadb.config import Settings

from embedder import embed_documents, embed_query

STORE_DIR = Path(__file__).parent / "store"
COLLECTION = "knowledge_base"


def get_collection(reset: bool = False):
    client = chromadb.PersistentClient(
        path=str(STORE_DIR), settings=Settings(anonymized_telemetry=False)
    )
    if reset:
        try:
            client.delete_collection(COLLECTION)
        except Exception:
            pass
    return client.get_or_create_collection(
        COLLECTION, metadata={"hnsw:space": "cosine"}
    )


def add_chunks(collection, chunks: list[dict]) -> None:
    """chunks: [{id, text, metadata}]. Embeds with the document encoder and upserts."""
    if not chunks:
        return
    collection.upsert(
        ids=[c["id"] for c in chunks],
        documents=[c["text"] for c in chunks],
        embeddings=embed_documents([c["text"] for c in chunks]),
        metadatas=[c["metadata"] for c in chunks],
    )


def search(collection, query: str, k: int = 4) -> list[dict]:
    """Returns top-k chunks as [{id, text, metadata, score}], score in [0,1] (1 = closest)."""
    res = collection.query(
        query_embeddings=[embed_query(query)],
        n_results=k,
        include=["documents", "metadatas", "distances"],
    )
    hits = []
    for cid, doc, meta, dist in zip(
        res["ids"][0], res["documents"][0], res["metadatas"][0], res["distances"][0]
    ):
        hits.append(
            {"id": cid, "text": doc, "metadata": meta, "score": round(1.0 - dist, 4)}
        )
    return hits
