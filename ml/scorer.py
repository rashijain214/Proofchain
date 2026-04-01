"""
ProofChain ML Authenticity Scorer (Phase 3)
============================================
Trains an Isolation Forest + feature engineering pipeline
on session data to detect anomalous / inauthentic behavior.

Usage:
  python scorer.py              # self-test
  python scorer.py --train      # train model on DB sessions
  python scorer.py --serve      # start FastAPI server on :5000
"""

import json
import sys
import os
import sqlite3
from typing import Optional
import numpy as np


def extract_features(events: list[dict]) -> dict:
    if not events:
        return _zero_features()

    timestamps = [e["t"] for e in events]
    duration = max(timestamps) - min(timestamps) if len(timestamps) > 1 else 1

    counts = {t: 0 for t in ["keystroke", "paste", "delete", "save", "error", "correction"]}
    total_chars = 0
    for e in events:
        t = e.get("type", "keystroke")
        counts[t] = counts.get(t, 0) + 1
        total_chars += e.get("n") or 0

    n = len(events)
    keystrokes = counts["keystroke"]
    pastes = counts["paste"]
    errors = counts["error"]
    corrections = counts["correction"]
    saves = counts["save"]
    deletes = counts["delete"]

    ks_events = [e for e in events if e.get("type") == "keystroke"]
    intervals = []
    for i in range(1, len(ks_events)):
        dt = ks_events[i]["t"] - ks_events[i - 1]["t"]
        if 0 < dt < 60_000:
            intervals.append(dt)

    mean_interval = float(np.mean(intervals)) if intervals else 0
    std_interval  = float(np.std(intervals))  if intervals else 0
    cv_interval   = std_interval / mean_interval if mean_interval > 0 else 0
    max_interval  = float(np.max(intervals)) if intervals else 0

    burst_ratio    = sum(1 for x in intervals if x < 50) / len(intervals) if intervals else 0
    long_gap_ratio = sum(1 for x in intervals if x > 300_000) / len(intervals) if intervals else 0

    paste_events    = [e for e in events if e.get("type") == "paste"]
    paste_chars     = sum(e.get("n", 0) for e in paste_events)
    paste_char_ratio = paste_chars / total_chars if total_chars > 0 else 0

    correction_density = (corrections + errors) / keystrokes if keystrokes > 0 else 0

    duration_min   = duration / 60_000
    events_per_min = n / duration_min if duration_min > 0 else 0
    chars_per_min  = total_chars / duration_min if duration_min > 0 else 0
    saves_per_hour = saves / (duration_min / 60) if duration_min > 0 else 0

    return {
        "n_events": n,
        "n_keystrokes": keystrokes,
        "n_pastes": pastes,
        "n_errors": errors,
        "n_corrections": corrections,
        "n_saves": saves,
        "n_deletes": deletes,
        "mean_interval_ms": mean_interval,
        "std_interval_ms": std_interval,
        "cv_interval": cv_interval,
        "max_interval_ms": max_interval,
        "burst_ratio": burst_ratio,
        "long_gap_ratio": long_gap_ratio,
        "paste_char_ratio": paste_char_ratio,
        "correction_density": correction_density,
        "events_per_min": events_per_min,
        "chars_per_min": chars_per_min,
        "saves_per_hour": saves_per_hour,
        "duration_ms": duration,
    }


def _zero_features() -> dict:
    return {k: 0.0 for k in [
        "n_events", "n_keystrokes", "n_pastes", "n_errors", "n_corrections",
        "n_saves", "n_deletes", "mean_interval_ms", "std_interval_ms",
        "cv_interval", "max_interval_ms", "burst_ratio", "long_gap_ratio",
        "paste_char_ratio", "correction_density", "events_per_min",
        "chars_per_min", "saves_per_hour", "duration_ms",
    ]}


FEATURE_COLS = list(_zero_features().keys())


def features_to_vector(f: dict) -> np.ndarray:
    return np.array([f[k] for k in FEATURE_COLS], dtype=np.float32)


def load_sessions_from_db(db_path: str) -> list[dict]:
    conn = sqlite3.connect(db_path)
    rows = conn.execute(
        "SELECT events, skill_signature FROM sessions WHERE events IS NOT NULL"
    ).fetchall()
    conn.close()
    sessions = []
    for events_json, sig_json in rows:
        events = json.loads(events_json or "[]")
        sig = json.loads(sig_json or "{}")
        sessions.append({"events": events, "signature": sig})
    return sessions


def _generate_synthetic_sessions(n: int) -> list[dict]:
    rng = np.random.default_rng(42)
    sessions = []
    for _ in range(n):
        n_events = int(rng.integers(200, 2000))
        t = 1_700_000_000_000
        events = []
        for _ in range(n_events):
            dt = int(rng.lognormal(5.3, 0.7))
            t += max(dt, 10)
            etype = rng.choice(
                ["keystroke", "delete", "correction", "paste", "save", "error"],
                p=[0.70, 0.10, 0.08, 0.06, 0.04, 0.02]
            )
            events.append({"t": t, "type": etype, "n": int(rng.integers(1, 5))})
        sessions.append({"events": events, "signature": {}})
    return sessions


def train(db_path: str, model_out: str = "model.pkl"):
    try:
        from sklearn.ensemble import IsolationForest
        from sklearn.preprocessing import StandardScaler
        from sklearn.pipeline import Pipeline
        import pickle
    except ImportError:
        print("Run: pip install scikit-learn")
        sys.exit(1)

    sessions = load_sessions_from_db(db_path)
    if len(sessions) < 10:
        print(f"Only {len(sessions)} sessions in DB — using synthetic data for training...")
        sessions = _generate_synthetic_sessions(200)

    X = np.vstack([features_to_vector(extract_features(s["events"])) for s in sessions])

    pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", IsolationForest(contamination=0.1, n_estimators=200, random_state=42)),
    ])
    pipe.fit(X)

    with open(model_out, "wb") as f:
        pickle.dump(pipe, f)

    print(f"Model trained on {len(sessions)} sessions → saved to {model_out}")
    return pipe


def score_session(events: list[dict], model_path: str = "model.pkl") -> dict:
    try:
        import pickle
        with open(model_path, "rb") as f:
            pipe = pickle.load(f)
    except FileNotFoundError:
        return {"ml_score": 50, "anomaly": False, "note": "model not trained yet — run: python scorer.py --train"}

    feats = extract_features(events)
    vec = features_to_vector(feats).reshape(1, -1)
    decision   = float(pipe.decision_function(vec)[0])
    prediction = int(pipe.predict(vec)[0])

    ml_score = max(0, min(100, int((decision + 0.5) * 100)))

    return {
        "ml_score": ml_score,
        "anomaly": prediction == -1,
        "features": feats,
        "decision_value": round(decision, 4),
    }


def serve():
    try:
        from fastapi import FastAPI
        from pydantic import BaseModel
        import uvicorn
    except ImportError:
        print("Run: pip install fastapi uvicorn pydantic")
        sys.exit(1)

    api = FastAPI(title="ProofChain ML Scorer")

    class ScoreRequest(BaseModel):
        events: list[dict]
        session_id: Optional[str] = None

    @api.post("/score")
    def score(req: ScoreRequest):
        return score_session(req.events)

    @api.get("/health")
    def health():
        return {"ok": True}

    print("ProofChain ML server running on http://localhost:5000")
    uvicorn.run(api, host="0.0.0.0", port=5000)


if __name__ == "__main__":
    if "--serve" in sys.argv:
        serve()
    elif "--train" in sys.argv:
        db_path = os.environ.get("DB_PATH", "../backend/data/proofchain.db")
        train(db_path)
    else:
        print("Running self-test...")
        synth = _generate_synthetic_sessions(50)
        for s in synth[:3]:
            feats = extract_features(s["events"])
            print(f"  cv={feats['cv_interval']:.2f}  paste_ratio={feats['paste_char_ratio']:.2f}  correction_density={feats['correction_density']:.2f}")
        print("Self-test passed. Use --train or --serve")