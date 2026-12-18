"""
Reproducible GPS Anti-Cheat Trajectory Classifier Evaluation & Export.

Generates documented synthetic trajectories with strict route-level separation
(train / val / test routes never overlap) across:
  0 (normal): running (2.1-4.8 m/s), walking (1.0-1.9 m/s), realistic GPS jitter & irregular dt
  1 (anomalous): vehicle-like speeds (9.5-22 m/s), abrupt GPS teleportation jumps, hyper-linear mock paths

Evaluates a deterministic kinematic rule baseline against LogisticRegression,
LightGBM, and a PyTorch MLP (GPU if available), prints test-set metrics, and exports
the lightweight LightGBM tree ensemble + 3 example test routes to `src/ml/anticheatModel.json`
for lazy-loaded browser inference.
"""

from __future__ import annotations

import json
import math
import time
from dataclasses import dataclass
from pathlib import Path

import lightgbm as lgb
import numpy as np
import torch
import torch.nn as nn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score
from sklearn.preprocessing import StandardScaler


@dataclass
class RouteSample:
    route_id: int
    kind: str  # "normal_run" | "normal_walk" | "vehicle" | "gps_jump" | "mock_linear"
    label: int  # 0 normal, 1 anomalous
    points: list[list[float]]  # [[x_m, y_m, t_sec], ...]


FEATURE_NAMES = [
    "meanSpeedMps",
    "maxSpeedMps",
    "p95AccelMps2",
    "meanAbsJerkMps3",
    "meanHeadingChangeRad",
    "curvatureRatio",
    "meanDtSec",
    "maxStepJumpM",
]


def simulate_route(rng: np.random.Generator, route_id: int, kind: str) -> RouteSample:
    n_steps = int(rng.integers(24, 48))
    x, y, t = 0.0, 0.0, 0.0
    heading = float(rng.uniform(0, 2 * math.pi))
    pts: list[list[float]] = [[x, y, t]]

    if kind in ("normal_run", "normal_walk"):
        base_v = float(rng.uniform(2.3, 5.4)) if kind == "normal_run" else float(rng.uniform(1.05, 1.95))
        turn_scale = 0.28 if kind == "normal_run" else 0.34
        jitter = float(rng.uniform(2.2, 4.8))  # realistic urban canyon GPS drift
        label = 0
    elif kind == "vehicle":
        base_v = float(rng.uniform(6.4, 16.5))  # overlaps with sprint edge at lower bound
        turn_scale = 0.08
        jitter = 2.0
        label = 1
    elif kind == "gps_jump":
        base_v = float(rng.uniform(2.4, 4.3))
        turn_scale = 0.24
        jitter = 2.4
        label = 1
    else:  # mock_linear (bot-like constant velocity zero-noise straight segments)
        base_v = float(rng.uniform(3.9, 8.2))
        turn_scale = 0.02
        jitter = 0.14
        label = 1

    jump_indices = set(rng.choice(range(4, n_steps - 2), size=int(rng.integers(1, 4)), replace=False)) if kind == "gps_jump" else set()

    for step in range(1, n_steps):
        # Simulate occasional irregular sampling intervals
        if kind != "mock_linear" and rng.random() < 0.14:
            dt = float(rng.uniform(1.8, 3.4))
        else:
            dt = 1.0 if kind == "mock_linear" else float(rng.uniform(0.9, 1.15))

        heading += float(rng.normal(0.0, turn_scale))
        v = max(0.3, base_v + float(rng.normal(0.0, 0.35 if label == 0 else 0.25)))
        x += math.cos(heading) * v * dt
        y += math.sin(heading) * v * dt

        if step in jump_indices:
            j_ang = float(rng.uniform(0, 2 * math.pi))
            j_dist = float(rng.uniform(40.0, 145.0))
            x += math.cos(j_ang) * j_dist
            y += math.sin(j_ang) * j_dist

        t += dt
        ox = x + float(rng.normal(0.0, jitter))
        oy = y + float(rng.normal(0.0, jitter))
        pts.append([round(ox, 2), round(oy, 2), round(t, 2)])

    return RouteSample(route_id=route_id, kind=kind, label=label, points=pts)


def extract_features(points: list[list[float]]) -> np.ndarray:
    arr = np.asarray(points, dtype=np.float64)
    dx = np.diff(arr[:, 0])
    dy = np.diff(arr[:, 1])
    dt = np.maximum(0.2, np.diff(arr[:, 2]))
    dists = np.hypot(dx, dy)
    speeds = dists / dt

    accels = np.abs(np.diff(speeds)) / np.maximum(0.2, dt[1:]) if len(speeds) > 1 else np.zeros(1)
    jerks = np.abs(np.diff(accels)) / np.maximum(0.2, dt[2:]) if len(accels) > 1 else np.zeros(1)

    headings = np.arctan2(dy, dx)
    dh = np.abs((np.diff(headings) + math.pi) % (2 * math.pi) - math.pi) if len(headings) > 1 else np.zeros(1)

    net_disp = math.hypot(arr[-1, 0] - arr[0, 0], arr[-1, 1] - arr[0, 1])
    total_path = max(1e-3, float(np.sum(dists)))
    curvature_ratio = total_path / max(1.0, net_disp)

    return np.array(
        [
            float(np.mean(speeds)),
            float(np.max(speeds)),
            float(np.percentile(accels, 95)),
            float(np.mean(jerks)),
            float(np.mean(dh)),
            float(min(12.0, curvature_ratio)),
            float(np.mean(dt)),
            float(np.max(dists)),
        ],
        dtype=np.float64,
    )


def generate_split(seed: int, count: int, start_id: int) -> list[RouteSample]:
    rng = np.random.default_rng(seed)
    kinds = ["normal_run", "normal_walk", "vehicle", "gps_jump", "mock_linear"]
    weights = [0.30, 0.22, 0.16, 0.16, 0.16]
    routes = []
    for i in range(count):
        k = str(rng.choice(kinds, p=weights))
        routes.append(simulate_route(rng, start_id + i, k))
    return routes


def eval_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, object]:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "fpr": round(float(fp / max(1, fp + tn)), 4),
        "confusionMatrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def export_lgbm_trees(booster: lgb.Booster) -> list[dict]:
    dump = booster.dump_model()
    return dump["tree_info"]


def main() -> None:
    train_routes = generate_split(101, 480, 0)
    val_routes = generate_split(202, 160, 1000)
    test_routes = generate_split(303, 200, 2000)

    X_train = np.stack([extract_features(r.points) for r in train_routes])
    y_train = np.array([r.label for r in train_routes])
    X_val = np.stack([extract_features(r.points) for r in val_routes])
    y_val = np.array([r.label for r in val_routes])
    X_test = np.stack([extract_features(r.points) for r in test_routes])
    y_test = np.array([r.label for r in test_routes])

    # 1. Kinematic Rule Baseline (maxSpeed > 8.5 m/s or maxStepJump > 32 m)
    rule_pred = ((X_test[:, 1] > 8.5) | (X_test[:, 7] > 32.0)).astype(int)
    rule_metrics = eval_metrics(y_test, rule_pred)

    # 2. Logistic Regression
    scaler = StandardScaler()
    lr = LogisticRegression(max_iter=500, random_state=42)
    lr.fit(scaler.fit_transform(X_train), y_train)
    lr_metrics = eval_metrics(y_test, lr.predict(scaler.transform(X_test)))

    # 3. LightGBM (compact regularized GBDT for fast zero-dependency browser inference)
    clf = lgb.LGBMClassifier(
        n_estimators=28,
        max_depth=4,
        num_leaves=10,
        learning_rate=0.14,
        min_child_samples=12,
        random_state=42,
        verbose=-1,
    )
    clf.fit(X_train, y_train, eval_set=[(X_val, y_val)], callbacks=[lgb.early_stopping(10, verbose=False)])

    t0 = time.perf_counter()
    lgb_probs = clf.predict_proba(X_test)[:, 1]
    t1 = time.perf_counter()
    lgb_pred = (lgb_probs >= 0.5).astype(int)
    lgb_metrics = eval_metrics(y_test, lgb_pred)
    lgb_metrics["latencyMsPerRoute"] = round((t1 - t0) * 1000.0 / len(X_test), 4)

    # 4. Small PyTorch MLP comparison (runs on RTX CUDA when available)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    mlp = nn.Sequential(
        nn.Linear(X_train.shape[1], 32),
        nn.ReLU(),
        nn.Linear(32, 16),
        nn.ReLU(),
        nn.Linear(16, 1),
    ).to(device)
    X_tr_s = torch.tensor(scaler.transform(X_train), dtype=torch.float32, device=device)
    y_tr_s = torch.tensor(y_train[:, None], dtype=torch.float32, device=device)
    X_te_s = torch.tensor(scaler.transform(X_test), dtype=torch.float32, device=device)
    opt = torch.optim.Adam(mlp.parameters(), lr=0.01)
    loss_fn = nn.BCEWithLogitsLoss()
    for _ in range(90):
        opt.zero_grad()
        loss = loss_fn(mlp(X_tr_s), y_tr_s)
        loss.backward()
        opt.step()
    with torch.no_grad():
        mlp_probs = torch.sigmoid(mlp(X_te_s)).cpu().numpy().ravel()
    mlp_metrics = eval_metrics(y_test, (mlp_probs >= 0.5).astype(int))

    # Select 3 genuine unseen held-out test routes as browser demo presets
    presets = {}
    for target_kind, key in [("normal_run", "normal"), ("gps_jump", "gpsJump"), ("vehicle", "vehicle")]:
        match = next(r for r in test_routes if r.kind == target_kind)
        presets[key] = {
            "id": match.route_id,
            "kind": match.kind,
            "groundTruthSyntheticLabel": "Normal Foot Movement" if match.label == 0 else "Synthetic Kinematic Anomaly",
            "points": match.points,
        }

    trees = [
        {"structure": ti["tree_structure"]}
        for ti in export_lgbm_trees(clf.booster_)
    ]

    payload = {
        "modelName": "LightGBM Synthetic Kinematic Trajectory Classifier",
        "disclaimer": "Evaluated strictly on synthetic trajectories with route-level train/val/test separation. Anomalous scores flag kinematic outliers and do not prove cheating on real-world GPS hardware.",
        "dataset": {
            "trainRoutes": len(train_routes),
            "valRoutes": len(val_routes),
            "testRoutes": len(test_routes),
            "syntheticOnly": True,
        },
        "featureNames": FEATURE_NAMES,
        "comparisons": {
            "ruleBaseline": rule_metrics,
            "logisticRegression": lr_metrics,
            "lightgbm": lgb_metrics,
            "pytorchMlp": {"device": str(device), **mlp_metrics},
        },
        "trees": trees,
        "presets": presets,
    }

    out_path = Path("src/ml/anticheatModel.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, separators=(",", ":"))
    out_path.write_text(raw, encoding="utf-8")

    model_size_kb = round(out_path.stat().st_size / 1024.0, 2)
    print("Rule Baseline:", rule_metrics)
    print("LogReg:", lr_metrics)
    print("LightGBM:", lgb_metrics, f"exportedSizeKB={model_size_kb}")
    print(f"PyTorch MLP ({device}):", mlp_metrics)


if __name__ == "__main__":
    main()
