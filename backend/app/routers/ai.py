"""Generative AI endpoints: administrative chat, clinic FAQs, report narratives."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.seed import CLINIC_POLICY_FAQS
from app.schemas.schemas import AIChatRequest
from app.services.ai_service import chat_assistant

router = APIRouter(prefix="/api/ai", tags=["Generative AI"])


@router.post("/chat")
def ai_chat(payload: AIChatRequest, db: Session = Depends(get_db)):
    return chat_assistant(payload.message, payload.promptMode, db)


@router.get("/faqs")
def approved_faqs():
    return CLINIC_POLICY_FAQS

