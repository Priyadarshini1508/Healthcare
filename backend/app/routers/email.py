"""Email reminder status, logs, test email, and scheduler trigger endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import get_db
from app.database.models import EmailLog, User
from app.schemas.schemas import EmailLogOut, EmailTestRequest
from app.services.auth_service import require_roles
from app.services.email_service import get_smtp_status, log_and_send_email, process_due_reminders
from app.utils.serializers import serialize_email_log

router = APIRouter(prefix="/api/email", tags=["Email & Scheduler"])


@router.get("/status")
def email_status(_: User = Depends(require_roles("admin", "staff"))):
    return get_smtp_status()


@router.get("/logs", response_model=list[EmailLogOut])
def email_logs(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    rows = db.query(EmailLog).order_by(EmailLog.created_at.desc()).limit(100).all()
    return [serialize_email_log(r) for r in rows]


@router.post("/test", response_model=EmailLogOut)
def send_test_email(
    payload: EmailTestRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    log = log_and_send_email(
        db=db,
        recipient_email=payload.toEmail,
        recipient_name="Test Recipient",
        subject=f"Test Email — {settings.clinic_name}",
        body_text=(
            f"Namaste,\n\nThis is a test email from {settings.clinic_name}.\n"
            f"Automated reminders are set to dispatch {settings.reminder_lead_hours} hour(s) before each appointment.\n\n"
            "Regards,\nMediFlow AI"
        ),
        email_type="test",
    )
    if log.status == "failed":
        raise HTTPException(status_code=502, detail=f"SMTP delivery failed: {log.detail}")
    return serialize_email_log(log)


@router.post("/run-scheduler")
def trigger_scheduler(_: User = Depends(require_roles("admin"))):
    return process_due_reminders()

