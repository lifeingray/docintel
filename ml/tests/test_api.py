"""The HTTP contract the TypeScript app depends on. Uses FastAPI's in-process TestClient —
no running server needed."""
from fastapi.testclient import TestClient

from api import app

client = TestClient(app)


def test_health_returns_status():
    r = client.get("/health")
    assert r.status_code == 200
    assert "status" in r.json()


def test_classify_contract():
    r = client.post("/classify", json={"text": "I would like a refund"})
    assert r.status_code == 200
    body = r.json()
    assert body["label"]
    assert 0.0 <= body["confidence"] <= 1.0
    assert body["source"] in {"trained-model", "heuristic"}


def test_classify_requires_text():
    assert client.post("/classify", json={}).status_code == 422  # pydantic validation
