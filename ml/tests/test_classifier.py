"""The classifier's serving contract: a stable dict shape, and a sensible keyword fallback."""
import classifier


def test_heuristic_routes_by_keyword():
    assert classifier._heuristic("I want a refund on my invoice")["label"] == "Billing"
    assert classifier._heuristic("reset my password please")["label"] == "Account & Login"
    assert classifier._heuristic("my api key returns a 429")["label"] == "Developer"


def test_classify_returns_stable_shape():
    r = classifier.classify("where is my order")
    assert set(r) >= {"label", "confidence", "source"}
    assert isinstance(r["label"], str) and r["label"]
    assert 0.0 <= r["confidence"] <= 1.0
    assert r["source"] in {"trained-model", "heuristic"}
