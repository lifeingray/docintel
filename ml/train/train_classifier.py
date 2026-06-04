"""Train a support-ticket routing classifier.

A deliberately classic, honest supervised-learning pipeline on a real public dataset:
load → stratified split → baseline → model → metrics → error analysis → save artifact.

The saved artifact is a scikit-learn Pipeline that takes raw text, so the serving layer
(ml/classifier.py → /classify) loads it and calls .predict()/.predict_proba() with no glue.
Training this is what flips the agent's classifier from the keyword heuristic to a real model.

Run:  ./.venv/bin/python train/train_classifier.py
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    classification_report,
    f1_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

ML_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS = ML_DIR / "artifacts"
DATA_CSV = ML_DIR.parent / "data" / "tickets.csv"
# Corrected/confirmed tickets promoted from the feedback flywheel (see app/lib/feedback.ts).
# These are real-language examples from "production", so we upweight them: they represent the
# distribution we actually serve, vs the templated base corpus.
FEEDBACK_CSV = ML_DIR.parent / "data" / "feedback_tickets.csv"
FEEDBACK_WEIGHT = 30.0
DATASET = "bitext/Bitext-customer-support-llm-chatbot-training-dataset"
RANDOM_STATE = 42


def load_data() -> pd.DataFrame:
    """Load the public support dataset; cache a slim CSV so re-runs are offline & fast."""
    if DATA_CSV.exists():
        return pd.read_csv(DATA_CSV)
    from datasets import load_dataset

    ds = load_dataset(DATASET, split="train")
    df = pd.DataFrame({"text": ds["instruction"], "label": ds["category"]})
    DATA_CSV.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(DATA_CSV, index=False)
    return df


def build_model() -> Pipeline:
    """TF-IDF (word 1–2 grams) + multinomial logistic regression.

    Strong, fast, and interpretable — the right baseline-beating model for short-text routing
    before reaching for anything heavier. min_df drops hapax noise; sublinear_tf dampens
    repeated terms.
    """
    return Pipeline(
        [
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
            ("clf", LogisticRegression(max_iter=1000, C=4.0)),
        ]
    )


def main() -> None:
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    df = load_data()
    print(f"Loaded {len(df):,} tickets across {df['label'].nunique()} categories.")

    X_train, X_test, y_train, y_test = train_test_split(
        df["text"], df["label"], test_size=0.2, stratify=df["label"], random_state=RANDOM_STATE
    )

    # Baseline: always predict the majority class. Establishes the floor any real model must beat.
    baseline = DummyClassifier(strategy="most_frequent").fit(X_train, y_train)
    base_acc = accuracy_score(y_test, baseline.predict(X_test))
    base_f1 = f1_score(y_test, baseline.predict(X_test), average="macro")

    # Fold in flywheel feedback (if any) as extra TRAIN rows — never into the test split, and
    # never the eval golden set. Upweighted because it's the real distribution we serve.
    train_text = list(X_train)
    train_label = list(y_train)
    weights = [1.0] * len(train_text)
    n_feedback = 0
    if FEEDBACK_CSV.exists():
        fb = pd.read_csv(FEEDBACK_CSV).dropna(subset=["text", "label"])
        n_feedback = len(fb)
        train_text += list(fb["text"])
        train_label += list(fb["label"])
        weights += [FEEDBACK_WEIGHT] * n_feedback
        print(f"Folded in {n_feedback} feedback rows (weight {FEEDBACK_WEIGHT}x).")

    # Model.
    model = build_model().fit(train_text, train_label, clf__sample_weight=weights)
    pred = model.predict(X_test)
    acc = accuracy_score(y_test, pred)
    macro_f1 = f1_score(y_test, pred, average="macro")

    print(f"\n{'':16}{'accuracy':>10}{'macro-F1':>10}")
    print(f"{'baseline':16}{base_acc:>10.3f}{base_f1:>10.3f}")
    print(f"{'tfidf+logreg':16}{acc:>10.3f}{macro_f1:>10.3f}")

    report = classification_report(y_test, pred, output_dict=True)
    print("\nPer-class (precision / recall / f1):")
    for label in sorted(df["label"].unique()):
        r = report[label]
        print(f"  {label:14} {r['precision']:.3f} / {r['recall']:.3f} / {r['f1-score']:.3f}")

    # Confusion matrix figure.
    labels = sorted(df["label"].unique())
    fig, ax = plt.subplots(figsize=(9, 8))
    ConfusionMatrixDisplay.from_predictions(
        y_test, pred, labels=labels, xticks_rotation=45, cmap="Blues", ax=ax, colorbar=False
    )
    ax.set_title("Ticket routing — confusion matrix (test set)")
    fig.tight_layout()
    fig.savefig(ARTIFACTS / "confusion_matrix.png", dpi=120)

    # Persist the artifact the serving layer loads, plus a metrics record for the eval dashboard.
    joblib.dump(model, ARTIFACTS / "classifier.joblib")
    (ARTIFACTS / "metrics.json").write_text(
        json.dumps(
            {
                "dataset": DATASET,
                "n_train": len(X_train),
                "n_test": len(X_test),
                "n_feedback": n_feedback,
                "labels": labels,
                "baseline": {"accuracy": base_acc, "macro_f1": base_f1},
                "model": {"accuracy": acc, "macro_f1": macro_f1, "per_class": report},
            },
            indent=2,
        )
    )
    print(f"\nSaved model → {ARTIFACTS / 'classifier.joblib'}")
    print(f"Saved metrics → {ARTIFACTS / 'metrics.json'}")


if __name__ == "__main__":
    main()
