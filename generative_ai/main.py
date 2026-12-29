from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .router import router as ai_router


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="MediFlow AI - Generative AI Service",
    description=(
        "Administrative Appointment Assistant, "
        "Policy-grounded FAQ Assistant and "
        "AI Appointment Report Generator."
    ),
    version="1.0.0"
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)


# ==========================================
# REGISTER GENAI ENDPOINTS
# ==========================================

app.include_router(
    ai_router,
    prefix="/api/ai"
)


# ==========================================
# ROOT ENDPOINT
# ==========================================

@app.get("/")
async def root():

    return {
        "application": "MediFlow AI",
        "module": "Generative AI",
        "version": "1.0.0",
        "status": "running",
        "documentation": "/docs",
        "health": "/api/ai/health"
    }