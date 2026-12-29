# MediFlow AI — Backend (FastAPI, ML, GenAI, ETL & Cloud)

Backend service for **Project 4: AI-Powered Healthcare Appointment & Health Analytics System**.

> **Responsible AI Notice:** Strictly for administrative workflows, scheduling optimization, and operational analytics. This system must **not** diagnose diseases, prescribe medication, or make clinical decisions.

## Architecture

```
backend/
├── app/
│   ├── main.py                # FastAPI app, CORS, startup table creation & seeding
│   ├── config.py              # Environment-driven settings (DB, JWT, LLM, AWS S3)
│   ├── database/
│   │   ├── db.py              # SQLAlchemy engine (SQLite dev / PostgreSQL prod)
│   │   ├── models.py          # User, Patient, Doctor, Appointment, CsvImportLog, Notification
│   │   └── seed.py            # Initial demo data matching React mockClinicData.js
│   ├── schemas/schemas.py     # Pydantic v2 validation schemas (camelCase JSON)
│   ├── routers/               # auth, users, patients, doctors, appointments, analytics, ml, ai, data, reports
│   ├── services/              # auth_service, ml_service, ai_service, analytics_service, s3_service
│   ├── ml_models/
│   │   ├── generate_dataset.py  # Generates 1,500-row non-clinical dataset CSV
│   │   ├── train_models.py      # Trains & compares Classification, Regression & K-Means
│   │   └── artifacts/           # Saved .pkl models + real metrics.json
│   └── etl/
│       ├── pipeline.py        # Pandas Extract -> Validate -> Clean -> Transform -> Load
│       └── pyspark_demo.py    # Large-scale PySpark ETL warehouse demo
├── aws/lambda_handler.py      # AWS Lambda S3 CSV validation & scheduled report job
├── data/appointments_dataset.csv
├── Dockerfile & docker-compose.yml
└── requirements.txt
```

## Quickstart (Local)

```bash
cd backend
python -m app.ml_models.generate_dataset
python -m app.ml_models.train_models
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs: **http://localhost:8000/docs**

### Demo Login Accounts (seeded automatically)
| Role | Email | Password |
|---|---|---|
| Admin | `admin@mediflowai.org` | `Admin@123` |
| Staff | `staff@mediflowai.org` | `Staff@123` |
| Doctor | `elena.rostova@mediflowai.org` | `Doctor@123` |

## API Modules

| Module | Prefix | Key Endpoints |
|---|---|---|
| Auth | `/api/auth` | `POST /register`, `POST /login`, `GET /me` |
| Users (Admin RBAC) | `/api/users` | `GET /`, `PATCH /{id}/role` |
| Patients CRUD | `/api/patients` | `GET /`, `GET /{id}`, `POST /`, `PUT /{id}`, `PATCH /{id}/notes`, `DELETE /{id}` |
| Doctors CRUD | `/api/doctors` | `GET /`, `GET /{id}/available-slots`, `POST /`, `PUT /{id}`, `PATCH /{id}/toggle-availability`, `DELETE /{id}` |
| Appointments CRUD | `/api/appointments` | `GET /`, `GET /check-conflict`, `POST /`, `PUT /{id}`, `POST /{id}/reschedule`, `POST /{id}/cancel`, `POST /{id}/reminder`, `DELETE /{id}` |
| Analytics | `/api/analytics` | `GET /kpis`, `GET /daily-forecast`, `GET /department-demand`, `GET /risk-queue`, `GET /clusters`, `GET /notifications` |
| Machine Learning | `/api/ml` | `GET /metrics`, `POST /predict-noshow`, `POST /predict-demand`, `GET /clusters`, `POST /train` |
| Generative AI | `/api/ai` | `POST /chat` (`zero-shot`, `few-shot`, `role-based`, `context-based`), `GET /faqs` |
| Data / ETL | `/api/data` | `POST /preview-csv`, `POST /upload-csv`, `POST /import-csv-text`, `GET /logs` |
| Reports | `/api/reports` | `GET /generate`, `GET /export-csv`, `GET /export-pdf` |

## Machine Learning Experiments

1. **Classification (No-Show Prediction):** Compares `Logistic Regression`, `Decision Tree`, `KNN`, and `Random Forest` using Accuracy, Precision, Recall, F1, ROC-AUC, and Confusion Matrix.
2. **Regression (Daily Demand Forecasting):** Compares `Linear Regression`, `Decision Tree Regressor`, and `Random Forest Regressor` using MAE, MSE, RMSE, and R².
3. **Clustering (Scheduling Patterns):** `K-Means (k=3)` with Silhouette Score and human-interpreted operational cohorts.

## Generative AI & Responsible AI

- **Features:** DB-grounded Appointment Chat Assistant, Clinic Policy FAQ Assistant, and AI Operational Report Narrative Generator.
- **Prompt Engineering:** Supports `zero-shot`, `few-shot`, `role-based`, and `context-based` modes via `POST /api/ai/chat`.
- **LLM Integration:** Configure `GEMINI_API_KEY` or `GROQ_API_KEY` in `.env` (never commit secrets). When omitted, a deterministic SQL-grounded engine answers cleanly with zero hallucinations.
- **Safety Guardrail:** Rejects clinical queries (diagnoses, prescriptions, symptoms, treatments).

## AWS Cloud Deployment Guide

1. **S3:** Create a private bucket (`AWS_S3_BUCKET`) for uploaded CSVs and generated CSV/PDF reports.
2. **IAM:** Attach a least-privilege IAM role to your EC2 instance (`s3:PutObject`, `s3:GetObject` on `mediflow/*`, CloudWatch Logs write).
3. **Docker + EC2:**
   ```bash
   docker build -t mediflow-backend .
   docker run -d -p 8000:8000 --env-file .env mediflow-backend
   ```
4. **Lambda:** Deploy `aws/lambda_handler.py` with an S3 `ObjectCreated` trigger for CSV validation and EventBridge schedule for daily reports.
5. **CloudWatch:** Configure log streaming from EC2/Docker and set AWS Cost Explorer billing alerts.

