"""Ticket classifier.

Loads the trained model artifact if it exists (produced in Phase 3, ml/train/), and falls
back to a transparent keyword heuristic otherwise. This lets the agent and API run
end-to-end today and silently upgrade to the trained model once it's available — the
`source` field in the response tells you which path answered.
"""
from __future__ import annotations

from pathlib import Path

import joblib

ARTIFACT = Path(__file__).parent / "artifacts" / "classifier.joblib"

# Heuristic fallback: maps a label to trigger keywords. Order matters (first match wins on
# ties is broken by score). Labels mirror the taxonomy the trained model will use.
_HEURISTIC = {
    "Billing": ["invoice", "charge", "payment", "refund", "card", "billing", "subscription"],
    "Account & Login": ["password", "login", "sign in", "reset", "2fa", "locked", "account"],
    "Orders": ["order", "shipping", "delivery", "track", "package", "delivered"],
    "Developer": ["api", "api key", "webhook", "rate limit", "integration", "401", "429"],
    "Security": ["sso", "saml", "security", "vulnerability", "session", "okta"],
    "Technical": ["slow", "outage", "bug", "error", "upload", "crash", "not working"],
}
_model = None
_loaded = False


def _try_load():
    global _model, _loaded
    if not _loaded:
        _loaded = True
        if ARTIFACT.exists():
            _model = joblib.load(ARTIFACT)
    return _model


def _heuristic(text: str) -> dict:
    t = text.lower()
    scores = {
        label: sum(1 for kw in kws if kw in t) for label, kws in _HEURISTIC.items()
    }
    best = max(scores, key=scores.get)
    if scores[best] == 0:
        return {"label": "Technical", "confidence": 0.2, "source": "heuristic"}
    conf = min(0.5 + 0.15 * scores[best], 0.9)
    return {"label": best, "confidence": round(conf, 2), "source": "heuristic"}


def classify(text: str) -> dict:
    model = _try_load()
    if model is None:
        return _heuristic(text)
    pred = model.predict([text])[0]
    conf = float(max(model.predict_proba([text])[0]))
    return {"label": str(pred), "confidence": round(conf, 3), "source": "trained-model"}
