"""
Train & evaluate all 3 mandatory ML experiments on the non-clinical appointment dataset:
1. Classification: Appointment No-Show Prediction
   (Logistic Regression, Decision Tree, KNN, Random Forest)
2. Regression: Daily Appointment Demand Forecasting
   (Linear Regression, Decision Tree Regressor, Random Forest Regressor)
3. Clustering: Scheduling Pattern Segmentation
   (K-Means, k=3 + Silhouette Score)

Saves trained best models (.pkl) and real evaluation metrics JSON to app/ml_models/artifacts/.
"""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    silhouette_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from app.config import ARTIFACTS_DIR, DATA_DIR
from app.ml_models.generate_dataset import generate_appointments_dataset


def _build_preprocessor(numeric_cols: list[str], categorical_cols: list[str]) -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), numeric_cols),
            ("cat", OneHotEncoder(handle_unknown="ignore"), categorical_cols),
        ]
    )


def train_all_models(dataset_path: Path | None = None) -> dict:
    csv_path = dataset_path or (DATA_DIR / "appointments_dataset.csv")
    if not csv_path.exists():
        generate_appointments_dataset(output_path=csv_path)

    df = pd.read_csv(csv_path)
    df = df.drop_duplicates().dropna(
        subset=[
            "lead_time_days",
            "prior_attendance_rate",
            "hour_of_day",
            "day_of_week",
            "reminder_sent",
            "department",
            "no_show",
        ]
    )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    # ============================================================
    # 1. CLASSIFICATION: Appointment No-Show Prediction
    # ============================================================
    cls_num = ["lead_time_days", "prior_attendance_rate", "hour_of_day", "day_of_week", "reminder_sent"]
    cls_cat = ["department"]
    X_cls = df[cls_num + cls_cat]
    y_cls = df["no_show"].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X_cls, y_cls, test_size=0.20, random_state=42, stratify=y_cls
    )

    classifiers = {
        "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
        "Decision Tree": DecisionTreeClassifier(max_depth=6, random_state=42),
        "K-Nearest Neighbors (KNN)": KNeighborsClassifier(n_neighbors=9),
        "Random Forest": RandomForestClassifier(n_estimators=150, max_depth=8, random_state=42),
    }

    cls_metrics = []
    trained_cls = {}

    for name, est in classifiers.items():
        pipe = Pipeline([
            ("prep", _build_preprocessor(cls_num, cls_cat)),
            ("model", est),
        ])
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        probs = pipe.predict_proba(X_test)[:, 1]
        cm = confusion_matrix(y_test, preds).tolist()
        metrics = {
            "name": name,
            "accuracy": round(accuracy_score(y_test, preds) * 100, 1),
            "precision": round(precision_score(y_test, preds, zero_division=0) * 100, 1),
            "recall": round(recall_score(y_test, preds, zero_division=0) * 100, 1),
            "f1": round(f1_score(y_test, preds, zero_division=0) * 100, 1),
            "rocAuc": round(roc_auc_score(y_test, probs), 3),
            "confusionMatrix": cm,
            "recommended": False,
        }
        cls_metrics.append(metrics)
        trained_cls[name] = pipe

    # Rank by ROC-AUC then F1
    cls_metrics.sort(key=lambda m: (m["rocAuc"], m["f1"]), reverse=True)
    best_cls_name = cls_metrics[0]["name"]
    cls_metrics[0]["recommended"] = True
    joblib.dump(trained_cls[best_cls_name], ARTIFACTS_DIR / "noshow_best_model.pkl")

    # Save individual models too so API can compare/override
    for name, pipe in trained_cls.items():
        slug = name.lower().replace(" ", "_").replace("(", "").replace(")", "").replace("-", "_")
        joblib.dump(pipe, ARTIFACTS_DIR / f"noshow_{slug}.pkl")

    # ============================================================
    # 2. REGRESSION: Daily Appointment Demand Forecasting
    # ============================================================
    daily_df = (
        df.groupby("appointment_date", as_index=False)
        .agg(
            day_of_week=("day_of_week", "first"),
            is_weekend=("is_weekend", "first"),
            month=("month", "first"),
            daily_volume=("daily_volume", "first"),
            prev_day_volume=("prev_day_volume", "first"),
            rolling_7d_avg=("rolling_7d_avg", "first"),
        )
        .sort_values("appointment_date")
        .reset_index(drop=True)
    )
    reg_features = ["day_of_week", "is_weekend", "month", "prev_day_volume", "rolling_7d_avg"]
    X_reg = daily_df[reg_features]
    y_reg = daily_df["daily_volume"]

    Xr_train, Xr_test, yr_train, yr_test = train_test_split(
        X_reg, y_reg, test_size=0.20, random_state=42
    )

    regressors = {
        "Linear Regression": LinearRegression(),
        "Decision Tree Regressor": DecisionTreeRegressor(max_depth=5, random_state=42),
        "Random Forest Regressor": RandomForestRegressor(n_estimators=120, max_depth=6, random_state=42),
    }

    reg_metrics = []
    trained_reg = {}
    for name, est in regressors.items():
        est.fit(Xr_train, yr_train)
        preds = est.predict(Xr_test)
        mse = mean_squared_error(yr_test, preds)
        reg_metrics.append({
            "name": name,
            "mae": round(float(mean_absolute_error(yr_test, preds)), 2),
            "mse": round(float(mse), 2),
            "rmse": round(float(np.sqrt(mse)), 2),
            "r2": round(float(r2_score(yr_test, preds)), 3),
            "recommended": False,
        })
        trained_reg[name] = est

    reg_metrics.sort(key=lambda m: (m["r2"], -m["rmse"]), reverse=True)
    best_reg_name = reg_metrics[0]["name"]
    reg_metrics[0]["recommended"] = True
    joblib.dump(trained_reg[best_reg_name], ARTIFACTS_DIR / "demand_best_model.pkl")

    # ============================================================
    # 3. CLUSTERING: Appointment Scheduling Pattern Discovery
    # ============================================================
    cluster_features = ["hour_of_day", "lead_time_days", "prior_attendance_rate"]
    scaler = StandardScaler()
    Xc_scaled = scaler.fit_transform(df[cluster_features])
    kmeans = KMeans(n_clusters=3, random_state=42, n_init=10)
    labels = kmeans.fit_predict(Xc_scaled)
    sil_score = round(float(silhouette_score(Xc_scaled, labels)), 3)

    df["cluster_id"] = labels
    total_n = len(df)

    # Human-interpret clusters based on actual centroid characteristics
    cluster_summaries = []
    colors = ["#0D9488", "#EF4444", "#6366F1"]
    for cid in range(3):
        sub = df[df["cluster_id"] == cid]
        avg_hour = float(sub["hour_of_day"].mean())
        avg_lead = float(sub["lead_time_days"].mean())
        no_show_pct = float(sub["no_show"].mean() * 100)

        if avg_lead >= 12 or no_show_pct >= 30:
            name = "Long-Lead High-Risk Cohort"
            color = "#EF4444"
            desc = "Longer booking lead times drive higher missed-visit risk. Prioritize 24h–48h SMS confirmations."
        elif avg_hour < 12.5:
            name = "Peak Morning Reliability"
            color = "#0D9488"
            desc = "Morning scheduling block with stronger attendance stability. Ideal for high-priority consultations."
        else:
            name = "Short-Lead Afternoon Cohort"
            color = "#6366F1"
            desc = "Moderate/short-lead afternoon bookings well suited for flexible rescheduling and backfill slots."

        # Sample points for frontend scatter visualization (hour vs no-show% per hour bucket)
        points = []
        for h_val, h_group in sub.groupby("hour_of_day"):
            points.append({
                "x": float(h_val),
                "y": round(float(h_group["no_show"].mean() * 100), 1),
                "z": int(len(h_group)),
                "cluster": name,
            })

        cluster_summaries.append({
            "id": f"cluster-{cid}",
            "clusterId": cid,
            "name": name,
            "appointmentCount": int(len(sub)),
            "sharePct": round(len(sub) / total_n * 100, 1),
            "avgHour": round(avg_hour, 1),
            "avgLeadDays": round(avg_lead, 1),
            "noShowRate": round(no_show_pct, 1),
            "avgPriorAttendance": round(float(sub["prior_attendance_rate"].mean()), 1),
            "color": color or colors[cid],
            "description": desc,
            "points": points,
        })

    joblib.dump({"scaler": scaler, "kmeans": kmeans}, ARTIFACTS_DIR / "clustering_model.pkl")

    summary = {
        "dataset": {
            "path": str(csv_path),
            "records": int(len(df)),
            "noShowRatePct": round(float(df["no_show"].mean() * 100), 2),
            "dailySamples": int(len(daily_df)),
            "features": {
                "classification": cls_num + cls_cat,
                "regression": reg_features,
                "clustering": cluster_features,
            },
        },
        "classification": {
            "bestModel": best_cls_name,
            "models": cls_metrics,
        },
        "regression": {
            "bestModel": best_reg_name,
            "models": reg_metrics,
        },
        "clustering": {
            "algorithm": "K-Means (k=3)",
            "silhouetteScore": sil_score,
            "clusters": cluster_summaries,
        },
        "disclaimer": (
            "Non-clinical operational ML models trained strictly on scheduling patterns "
            "(lead time, reminder status, slot hour, day of week, prior attendance). "
            "Must NOT be used for medical diagnosis or clinical decision-making."
        ),
    }

    metrics_path = ARTIFACTS_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Training complete! Best Classifier: {best_cls_name} | Best Regressor: {best_reg_name} | Silhouette: {sil_score}")
    return summary


if __name__ == "__main__":
    train_all_models()

