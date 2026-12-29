"""
Exploratory Data Analysis (EDA) for MediFlow AI Appointment Dataset.

Generates all 4 mandatory EDA charts requested in the Group Project Guide:
1. Bar Chart         -> Appointments & No-Show Rate by Department
2. Histogram         -> Lead Time Distribution (Days Before Slot)
3. Line Chart        -> Daily Appointment Volume & 7-Day Rolling Average
4. Correlation Chart -> Feature Correlation Matrix Heatmap

Also prints and saves a complete Markdown summary report (`eda_summary.md`)
including shape, data types, missing values, duplicates, and descriptive stats.

Run:
    python -m app.ml_models.eda
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from app.config import BASE_DIR, DATA_DIR

EDA_DIR = BASE_DIR / "eda_output"


def run_eda(csv_path: Path | None = None, output_dir: Path | None = None) -> dict:
    src = csv_path or (DATA_DIR / "appointments_dataset.csv")
    out = output_dir or EDA_DIR
    out.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(src)

    # Basic data quality checks
    rows, cols = df.shape
    missing_total = int(df.isnull().sum().sum())
    dup_count = int(df.duplicated().sum())
    no_show_pct = round(float(df["no_show"].mean() * 100), 2)

    plt.rcParams.update({
        "figure.facecolor": "white",
        "axes.facecolor": "#F8FAFC",
        "axes.edgecolor": "#CBD5E1",
        "axes.grid": True,
        "grid.color": "#E2E8F0",
        "grid.linestyle": "--",
        "grid.alpha": 0.7,
    })

    # 1. BAR CHART: Total Appointments & No-Show Rate by Department
    dept_stats = (
        df.groupby("department")
        .agg(total=("appointment_id", "count"), no_show_rate=("no_show", lambda s: s.mean() * 100))
        .sort_values("total", ascending=False)
    )
    short_labels = [
        d.replace("Outpatient ", "").replace(" & Audiology", "") for d in dept_stats.index
    ]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 5))
    ax1.bar(short_labels, dept_stats["total"], color="#0D9488", edgecolor="#0F766E")
    ax1.set_title("Appointment Volume by Department", fontsize=12, fontweight="bold")
    ax1.set_ylabel("Number of Appointments")
    ax1.tick_params(axis="x", rotation=25)
    for i, v in enumerate(dept_stats["total"]):
        ax1.text(i, v + 4, str(int(v)), ha="center", fontsize=9, fontweight="bold")

    ax2.bar(short_labels, dept_stats["no_show_rate"], color="#6366F1", edgecolor="#4F46E5")
    ax2.set_title("No-Show Rate (%) by Department", fontsize=12, fontweight="bold")
    ax2.set_ylabel("No-Show Rate (%)")
    ax2.tick_params(axis="x", rotation=25)
    for i, v in enumerate(dept_stats["no_show_rate"]):
        ax2.text(i, v + 0.5, f"{v:.1f}%", ha="center", fontsize=9, fontweight="bold")

    plt.suptitle("MediFlow AI — Department Volume & Attendance Analysis", fontsize=14, fontweight="bold")
    plt.tight_layout()
    bar_path = out / "1_department_bar_chart.png"
    plt.savefig(bar_path, dpi=150)
    plt.close()

    # 2. HISTOGRAM: Lead Time & Prior Attendance Distributions
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 5))
    ax1.hist(df["lead_time_days"], bins=20, color="#0D9488", edgecolor="white", alpha=0.9)
    ax1.axvline(df["lead_time_days"].mean(), color="#EF4444", linestyle="--", linewidth=2,
                label=f"Mean: {df['lead_time_days'].mean():.1f}d")
    ax1.set_title("Lead Time Distribution (Days Before Slot)", fontsize=12, fontweight="bold")
    ax1.set_xlabel("Lead Time (Days)")
    ax1.set_ylabel("Frequency")
    ax1.legend()

    ax2.hist(df["prior_attendance_rate"], bins=20, color="#6366F1", edgecolor="white", alpha=0.9)
    ax2.axvline(df["prior_attendance_rate"].mean(), color="#EF4444", linestyle="--", linewidth=2,
                label=f"Mean: {df['prior_attendance_rate'].mean():.1f}%")
    ax2.set_title("Prior Attendance Rate Distribution", fontsize=12, fontweight="bold")
    ax2.set_xlabel("Prior Attendance (%)")
    ax2.set_ylabel("Frequency")
    ax2.legend()

    plt.suptitle("MediFlow AI — Key Feature Histograms", fontsize=14, fontweight="bold")
    plt.tight_layout()
    hist_path = out / "2_feature_histograms.png"
    plt.savefig(hist_path, dpi=150)
    plt.close()

    # 3. LINE CHART: Daily Appointment Volume & 7-Day Rolling Average (last 45 days)
    daily = (
        df.groupby("appointment_date", as_index=False)
        .agg(daily_volume=("appointment_id", "count"))
        .sort_values("appointment_date")
    )
    # Use the synthetic clinic daily_volume column for cleaner time-series trend
    daily_trend = (
        df.groupby("appointment_date", as_index=False)
        .agg(daily_volume=("daily_volume", "first"), rolling_7d_avg=("rolling_7d_avg", "first"))
        .sort_values("appointment_date")
        .tail(45)
    )
    x_idx = np.arange(len(daily_trend))
    fig, ax = plt.subplots(figsize=(12, 5))
    ax.plot(x_idx, daily_trend["daily_volume"], color="#0D9488", linewidth=1.8, marker="o",
            markersize=3.5, label="Daily Clinic Volume")
    ax.plot(x_idx, daily_trend["rolling_7d_avg"], color="#6366F1", linewidth=2.5,
            linestyle="--", label="7-Day Rolling Average")
    tick_step = max(1, len(daily_trend) // 8)
    ax.set_xticks(x_idx[::tick_step])
    ax.set_xticklabels(daily_trend["appointment_date"].str.slice(5).iloc[::tick_step], rotation=25)
    ax.set_title("Daily Appointment Volume Trend (Last 45 Days)", fontsize=13, fontweight="bold")
    ax.set_xlabel("Date (MM-DD)")
    ax.set_ylabel("Appointments per Day")
    ax.legend()
    plt.tight_layout()
    line_path = out / "3_daily_volume_line_chart.png"
    plt.savefig(line_path, dpi=150)
    plt.close()

    # 4. CORRELATION HEATMAP (Numeric Operational Features)
    num_cols = [
        "lead_time_days",
        "prior_attendance_rate",
        "hour_of_day",
        "day_of_week",
        "is_weekend",
        "reminder_sent",
        "no_show",
        "daily_volume",
    ]
    corr = df[num_cols].corr()
    fig, ax = plt.subplots(figsize=(9, 7))
    im = ax.imshow(corr.values, cmap="RdYlGn_r", vmin=-1, vmax=1)
    ax.set_xticks(np.arange(len(num_cols)))
    ax.set_yticks(np.arange(len(num_cols)))
    labels = [c.replace("_", " ").title() for c in num_cols]
    ax.set_xticklabels(labels, rotation=35, ha="right", fontsize=9)
    ax.set_yticklabels(labels, fontsize=9)
    for i in range(len(num_cols)):
        for j in range(len(num_cols)):
            val = corr.values[i, j]
            text_color = "white" if abs(val) > 0.55 else "#172B3A"
            ax.text(j, i, f"{val:.2f}", ha="center", va="center", color=text_color, fontsize=8, fontweight="bold")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    ax.set_title("Feature Correlation Matrix (Non-Clinical Operational Data)", fontsize=13, fontweight="bold")
    plt.tight_layout()
    corr_path = out / "4_correlation_heatmap.png"
    plt.savefig(corr_path, dpi=150)
    plt.close()

    # Write Markdown summary report
    hourly_ns = df.groupby("hour_of_day")["no_show"].mean().mul(100).round(1)
    rem_ns = df.groupby("reminder_sent")["no_show"].mean().mul(100).round(1)

    summary_md = f"""# MediFlow AI — Exploratory Data Analysis (EDA) Report

- **Dataset:** `{src.name}`
- **Rows × Columns:** `{rows} × {cols}`
- **Missing Values:** `{missing_total}`
- **Duplicate Rows:** `{dup_count}`
- **Overall No-Show Rate:** `{no_show_pct}%`

## Key Operational Insights
- **Reminder Effect:** Appointments **without** a reminder had a `{rem_ns.get(0, 0)}%` no-show rate vs **`{rem_ns.get(1, 0)}%`** when a reminder was sent.
- **Peak Risk Hour:** Highest no-show rate occurs at `{int(hourly_ns.idxmax())}:00` (`{hourly_ns.max()}%`); lowest occurs at `{int(hourly_ns.idxmin())}:00` (`{hourly_ns.min()}%`).
- **Lead Time:** Mean `{df['lead_time_days'].mean():.1f}` days (median `{df['lead_time_days'].median():.1f}` days, max `{int(df['lead_time_days'].max())}` days).
- **Prior Attendance:** Mean `{df['prior_attendance_rate'].mean():.1f}%`.

## Generated Charts
1. **Bar Chart:** `{bar_path.name}` — Volume & No-Show Rate by Department
2. **Histograms:** `{hist_path.name}` — Lead Time & Prior Attendance Distributions
3. **Line Chart:** `{line_path.name}` — Daily Volume & 7-Day Rolling Average
4. **Correlation Heatmap:** `{corr_path.name}` — Numeric Feature Correlations

## Descriptive Statistics
```text
{df[num_cols].describe().round(2).to_string()}
```
"""
    report_path = out / "eda_summary.md"
    report_path.write_text(summary_md, encoding="utf-8")

    print(f"EDA completed! Generated 4 charts + summary report in: {out}")
    return {
        "outputDir": str(out),
        "rows": rows,
        "columns": cols,
        "missingValues": missing_total,
        "duplicates": dup_count,
        "noShowRatePct": no_show_pct,
        "charts": [bar_path.name, hist_path.name, line_path.name, corr_path.name],
        "report": report_path.name,
    }


if __name__ == "__main__":
    run_eda()
