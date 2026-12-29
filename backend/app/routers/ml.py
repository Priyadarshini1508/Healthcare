"""Machine Learning endpoints: metrics, no-show prediction, demand forecast, clustering, retrain."""
from fastapi import APIRouter, Depends

from app.config import BASE_DIR, DATA_DIR
from app.database.models import User
from app.ml_models.eda import run_eda
from app.ml_models.train_models import train_all_models
from app.schemas.schemas import DemandPredictionRequest, NoShowPredictionRequest
from app.services.auth_service import require_roles
from app.services.ml_service import (
    get_clusters,
    get_model_metrics,
    predict_demand,
    predict_noshow,
    refresh_cache,
)

router = APIRouter(prefix="/api/ml", tags=["Machine Learning"])


@router.get("/metrics")
def model_metrics():
    return get_model_metrics()


@router.post("/predict")
@router.post("/predict-noshow")
def predict_appointment_noshow(payload: NoShowPredictionRequest):
    return predict_noshow(
        lead_time_days=payload.leadTimeDays,
        prior_attendance_rate=payload.priorAttendanceRate,
        hour_of_day=payload.hourOfDay,
        day_of_week=payload.dayOfWeek,
        reminder_sent=payload.reminderSent,
        department=payload.department,
        model_name=payload.modelName,
    )


@router.post("/predict-demand")
def predict_daily_demand(payload: DemandPredictionRequest):
    return predict_demand(
        day_of_week=payload.dayOfWeek,
        is_weekend=payload.isWeekend,
        month=payload.month,
        prev_day_volume=payload.prevDayVolume,
        rolling_7d_avg=payload.rolling7dAvg,
    )


@router.get("/clusters")
def appointment_clusters():
    return get_clusters()


@router.post("/train")
def retrain_models(_: User = Depends(require_roles("admin"))):
    train_all_models()
    return refresh_cache()


def _eda_payload() -> dict:
    import pandas as pd

    eda_dir = BASE_DIR / "eda_output"
    charts = [
        {"file": "1_department_bar_chart.png", "title": "Bar Chart — Volume & No-Show Rate by Department"},
        {"file": "2_feature_histograms.png", "title": "Histograms — Lead Time & Prior Attendance"},
        {"file": "3_daily_volume_line_chart.png", "title": "Line Chart — Daily Volume & 7-Day Rolling Average"},
        {"file": "4_correlation_heatmap.png", "title": "Correlation Heatmap — Numeric Operational Features"},
    ]
    if not all((eda_dir / c["file"]).exists() for c in charts):
        run_eda(output_dir=eda_dir)

    df = pd.read_csv(DATA_DIR / "appointments_dataset.csv")
    rem_ns = df.groupby("reminder_sent")["no_show"].mean().mul(100).round(1)
    hourly_ns = df.groupby("hour_of_day")["no_show"].mean().mul(100).round(1)
    return {
        "rows": int(df.shape[0]),
        "columns": int(df.shape[1]),
        "missingValues": int(df.isnull().sum().sum()),
        "duplicates": int(df.duplicated().sum()),
        "noShowRatePct": round(float(df["no_show"].mean() * 100), 1),
        "noShowWithoutReminderPct": float(rem_ns.get(0, 0)),
        "noShowWithReminderPct": float(rem_ns.get(1, 0)),
        "peakRiskHour": f"{int(hourly_ns.idxmax())}:00 ({hourly_ns.max()}%)",
        "lowestRiskHour": f"{int(hourly_ns.idxmin())}:00 ({hourly_ns.min()}%)",
        "charts": [{**c, "url": f"/eda-charts/{c['file']}"} for c in charts],
    }


@router.get("/eda")
def get_eda_report():
    return _eda_payload()


@router.post("/eda/run")
def regenerate_eda(_: User = Depends(require_roles("admin"))):
    run_eda()
    return _eda_payload()

