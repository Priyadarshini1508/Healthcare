"""MediFlow AI — FastAPI Application Entry Point."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import BASE_DIR, settings
from app.database.db import Base, SessionLocal, engine
from app.database.seed import DEPARTMENTS, STANDARD_TIME_SLOTS, seed_database
from app.routers import (
    ai,
    analytics,
    appointments,
    auth,
    data,
    doctors,
    email,
    ml,
    patients,
    reports,
    users,
)
from app.services.email_service import get_smtp_status, start_email_scheduler, stop_email_scheduler


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    start_email_scheduler()
    yield
    stop_email_scheduler()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-Powered Healthcare Appointment & Operational Analytics Backend "
        f"({settings.clinic_name}). Administrative & operational support only."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all API modules
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(patients.router)
app.include_router(doctors.router)
app.include_router(appointments.router)
app.include_router(analytics.router)
app.include_router(ml.router)
app.include_router(ai.router)
app.include_router(data.router)
app.include_router(reports.router)
app.include_router(email.router)

# Serve generated Matplotlib EDA charts directly for the React Analytics UI
EDA_OUTPUT_DIR = BASE_DIR / "eda_output"
EDA_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/eda-charts", StaticFiles(directory=str(EDA_OUTPUT_DIR)), name="eda-charts")


@app.get("/", tags=["Health"])
def root():
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "clinicName": settings.clinic_name,
        "status": "running",
        "clinicToday": settings.today,
        "docsUrl": "/docs",
        "notice": "Administrative & operational scheduling API only (non-clinical).",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "environment": settings.environment,
        "clinicToday": settings.today,
    }


@app.get("/api/meta", tags=["Health"])
def clinic_metadata():
    return {
        "clinicName": settings.clinic_name,
        "clinicToday": settings.today,
        "departments": DEPARTMENTS,
        "standardTimeSlots": STANDARD_TIME_SLOTS,
        "reminderLeadHours": settings.reminder_lead_hours,
        "emailConfigured": get_smtp_status()["configured"],
    }
