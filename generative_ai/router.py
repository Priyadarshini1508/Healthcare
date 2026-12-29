from fastapi import APIRouter, HTTPException

from .config import GEMINI_API_KEY, GEMINI_MODEL

from .schemas import (
    ChatRequest,
    ChatResponse,
    FAQRequest,
    FAQResponse,
    ReportRequest,
    ReportResponse
)

from .appointment_assistant import appointment_assistant
from .faq_assistant import faq_assistant
from .report_generator import report_generator
from .llm_service import LLMServiceError


router = APIRouter(
    tags=["Generative AI"]
)


# ==========================================
# 1. GENAI HEALTH CHECK
# ==========================================

@router.get("/health")
async def health_check():

    return {
        "service": "MediFlow Generative AI",
        "status": "running",
        "provider": "Gemini",
        "model": GEMINI_MODEL,
        "apiKeyConfigured": bool(GEMINI_API_KEY),
        "features": [
            "Appointment Assistant",
            "Administrative FAQ Assistant",
            "Appointment Report Generator"
        ]
    }


# ==========================================
# 2. AI APPOINTMENT ASSISTANT
# ==========================================

@router.post(
    "/chat",
    response_model=ChatResponse
)
async def chat(request: ChatRequest):

    try:

        return await appointment_assistant.answer(
            request
        )

    except LLMServiceError as error:

        raise HTTPException(
            status_code=503,
            detail=str(error)
        ) from None

    except ValueError:

        raise HTTPException(
            status_code=422,
            detail="Invalid appointment request."
        ) from None


# ==========================================
# 3. ADMINISTRATIVE FAQ ASSISTANT
# ==========================================

@router.post(
    "/faq",
    response_model=FAQResponse
)
async def faq(request: FAQRequest):

    try:

        return await faq_assistant.answer(
            request.question
        )

    except LLMServiceError as error:

        raise HTTPException(
            status_code=503,
            detail=str(error)
        ) from None

    except ValueError:

        raise HTTPException(
            status_code=422,
            detail="Invalid FAQ request."
        ) from None


# ==========================================
# 4. AI APPOINTMENT REPORT GENERATOR
# ==========================================

@router.post(
    "/reports",
    response_model=ReportResponse
)
async def generate_report(
    request: ReportRequest
):

    try:

        return await report_generator.generate(
            request
        )

    except LLMServiceError as error:

        raise HTTPException(
            status_code=503,
            detail=str(error)
        ) from None

    except ValueError:

        raise HTTPException(
            status_code=422,
            detail="Invalid report criteria or clinic data."
        ) from None