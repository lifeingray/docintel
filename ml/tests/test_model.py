"""The trained model must satisfy the contract classifier.py relies on: a text-in Pipeline
that supports predict() and predict_proba()."""
from train.train_classifier import build_model

X = [
    "i want a refund", "refund my order please", "give me a refund",
    "reset my password", "password reset help", "i forgot my password",
    "where is my order", "track my order", "my order status",
]
y = ["REFUND", "REFUND", "REFUND", "ACCOUNT", "ACCOUNT", "ACCOUNT", "ORDER", "ORDER", "ORDER"]


def test_pipeline_fits_and_predicts_from_raw_text():
    model = build_model().fit(X, y)
    pred = model.predict(["i need my money back"])
    assert isinstance(pred[0], str)


def test_pipeline_exposes_calibrated_probabilities():
    model = build_model().fit(X, y)
    proba = model.predict_proba(["please refund me"])
    assert proba.shape[1] == 3  # one column per class
    assert abs(proba[0].sum() - 1.0) < 1e-6
