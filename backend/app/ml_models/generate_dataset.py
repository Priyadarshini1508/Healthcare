"""
Generate a realistic synthetic 1,500-row healthcare appointment operations dataset.
Strictly non-clinical scheduling features only (no diagnoses, symptoms, or sensitive attributes).
"""
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from app.config import DATA_DIR
from app.database.seed import DEPARTMENTS


def generate_appointments_dataset(
    n_rows: int = 1500, seed: int = 42, output_path: Path | None = None
) -> Path:
    rng = np.random.default_rng(seed)
    target_path = output_path or (DATA_DIR / "appointments_dataset.csv")

    start_date = date(2026, 6, 1)
    day_offsets = rng.integers(0, 210, size=n_rows)
    appt_dates = [start_date + timedelta(days=int(d)) for d in day_offsets]
    days_of_week = [d.weekday() for d in appt_dates]
    months = [d.month for d in appt_dates]

    departments = rng.choice(
        DEPARTMENTS,
        size=n_rows,
        p=[0.24, 0.16, 0.13, 0.15, 0.12, 0.10, 0.10],
    )
    hours = rng.choice([9, 10, 11, 12, 14, 15, 16, 17], size=n_rows)
    lead_time_days = np.clip(rng.exponential(scale=8.5, size=n_rows).round().astype(int), 0, 45)
    prior_attendance_rate = np.clip(rng.normal(loc=82, scale=14, size=n_rows), 30, 100).round(1)
    reminder_sent = rng.binomial(n=1, p=np.where(lead_time_days >= 14, 0.52, 0.80))

    # Operational no-show probability model (non-clinical patterns)
    logit = (
        -1.95
        + 0.085 * lead_time_days
        - 0.042 * (prior_attendance_rate - 70)
        + np.where(hours >= 15, 0.85, np.where(hours <= 11, -0.40, 0.05))
        + np.where(reminder_sent == 0, 1.15, -0.55)
        + np.where(np.isin(days_of_week, [0, 4, 5]), 0.25, 0.0)
        + np.where(departments == "Dermatology", 0.25, 0.0)
        + np.where(departments == "Pediatrics", -0.25, 0.0)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    no_show = rng.binomial(n=1, p=prob)

    # Also compute daily appointment volume & rolling 7-day average per date for Regression
    df = pd.DataFrame({
        "appointment_id": [f"SYN-{10000 + i}" for i in range(n_rows)],
        "appointment_date": [d.isoformat() for d in appt_dates],
        "month": months,
        "day_of_week": days_of_week,
        "is_weekend": [1 if dow >= 5 else 0 for dow in days_of_week],
        "department": departments,
        "hour_of_day": hours,
        "lead_time_days": lead_time_days,
        "prior_attendance_rate": prior_attendance_rate,
        "reminder_sent": reminder_sent,
        "no_show": no_show,
    })

    # Attach synthetic daily volume features for demand forecasting regression
    daily_counts = (
        df.groupby("appointment_date").size().rename("observed_daily_volume").reset_index()
    )
    daily_counts = daily_counts.sort_values("appointment_date").reset_index(drop=True)
    # Add realistic seasonality & weekday demand signal
    dow_series = pd.to_datetime(daily_counts["appointment_date"]).dt.weekday
    base_vol = 28 + np.where(dow_series < 5, 10, -8) + rng.normal(0, 3.0, size=len(daily_counts))
    daily_counts["daily_volume"] = np.clip(np.round(base_vol), 10, 60).astype(int)
    daily_counts["prev_day_volume"] = daily_counts["daily_volume"].shift(1).bfill().astype(int)
    daily_counts["rolling_7d_avg"] = (
        daily_counts["daily_volume"].rolling(7, min_periods=1).mean().round(2)
    )

    df = df.merge(
        daily_counts[["appointment_date", "daily_volume", "prev_day_volume", "rolling_7d_avg"]],
        on="appointment_date",
        how="left",
    )

    target_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(target_path, index=False)
    print(f"Generated {len(df)} appointment records -> {target_path}")
    return target_path


if __name__ == "__main__":
    generate_appointments_dataset()

