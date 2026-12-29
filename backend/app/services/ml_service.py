"""ML inference service loading trained scikit-learn joblib artifacts."""
import json
from typing import Optional

import joblib
import pandas as pd

from app.config import ARTIFACTS_DIR

_cache: dict = {}


def _load_metrics() -> dict:
    metrics_path = ARTIFACTS_DIR / "metrics.json"
    if not metrics_path.exists():
        from app.ml_models.train_models import train_all_models
        return train_all_models()
    return json.loads(metrics_path.read_text(encoding="utf-8"))


def get_model_metrics() -> dict:
    if "metrics" not in _cache:
        _cache["metrics"] = _load_metrics()
    return _cache["metrics"]


def refresh_cache() -> dict:
    _cache.clear()
    return get_model_metrics()


def _get_noshow_model(model_name: Optional[str] = None):
    if model_name:
        slug = model_name.lower().replace(" ", "_").replace("(", "").replace(")", "").replace("-", "_")
        path = ARTIFACTS_DIR / f"noshow_{slug}.pkl"
        if path.exists():
            return joblib.load(path), model_name
    key = "noshow_best"
    if key not in _cache:
        path = ARTIFACTS_DIR / "noshow_best_model.pkl"
        if not path.exists():
            refresh_cache()
        _cache[key] = joblib.load(path)
    best_name = get_model_metrics()["classification"]["bestModel"]
    return _cache[key], best_name


def predict_noshow(
    lead_time_days: int,
    prior_attendance_rate: float,
    hour_of_day: int,
    day_of_week: int = 1,
    reminder_sent: bool = True,
    department: str = "General Medicine",
    model_name: Optional[str] = None,
) -> dict:
    model, used_model = _get_noshow_model(model_name)
    row = pd.DataFrame([{
        "lead_time_days": lead_time_days,
        "prior_attendance_rate": prior_attendance_rate,
        "hour_of_day": hour_of_day,
        "day_of_week": day_of_week,
        "reminder_sent": 1 if reminder_sent else 0,
        "department": department,
    }])
    prob = float(model.predict_proba(row)[0][1]) * 100.0
    probability = max(5, min(95, round(prob)))
    tier = "High" if probability >= 60 else ("Medium" if probability >= 30 else "Low")

    drivers = []
    if lead_time_days >= 14:
        drivers.append({"label": f"{lead_time_days}d Lead Time", "impact": "high"})
    elif lead_time_days >= 7:
        drivers.append({"label": f"{lead_time_days}d Lead Time", "impact": "medium"})
    else:
        drivers.append({"label": f"{lead_time_days}d Short Lead", "impact": "low"})

    if prior_attendance_rate < 65:
        drivers.append({"label": f"{round(prior_attendance_rate)}% Prior Attendance", "impact": "high"})
    elif prior_attendance_rate < 85:
        drivers.append({"label": f"{round(prior_attendance_rate)}% Prior Attendance", "impact": "medium"})
    else:
        drivers.append({"label": f"{round(prior_attendance_rate)}% High Attendance", "impact": "low"})

    if hour_of_day >= 15:
        drivers.append({"label": f"Late Slot ({hour_of_day}:00)", "impact": "medium"})
    elif hour_of_day <= 11:
        drivers.append({"label": f"Morning Slot ({hour_of_day}:00)", "impact": "low"})

    if not reminder_sent:
        drivers.append({"label": "Reminder Pending", "impact": "high"})
    else:
        drivers.append({"label": "Reminder Dispatched", "impact": "low"})

    return {
        "probability": probability,
        "tier": tier,
        "modelUsed": used_model,
        "drivers": drivers,
    }


def predict_demand(
    day_of_week: int,
    is_weekend: int,
    month: int,
    prev_day_volume: float,
    rolling_7d_avg: float,
) -> dict:
    key = "demand_best"
    if key not in _cache:
        path = ARTIFACTS_DIR / "demand_best_model.pkl"
        if not path.exists():
            refresh_cache()
        _cache[key] = joblib.load(path)
    row = pd.DataFrame([{
        "day_of_week": day_of_week,
        "is_weekend": is_weekend,
        "month": month,
        "prev_day_volume": prev_day_volume,
        "rolling_7d_avg": rolling_7d_avg,
    }])
    predicted = float(_cache[key].predict(row)[0])
    return {
        "predictedVolume": max(1, round(predicted)),
        "rawPrediction": round(predicted, 2),
        "modelUsed": get_model_metrics()["regression"]["bestModel"],
    }


def get_clusters() -> dict:
    return get_model_metrics()["clustering"]

