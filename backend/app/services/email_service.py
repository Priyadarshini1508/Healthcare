"""
Real Email Reminder Service (SMTP + APScheduler + DB Audit Log).

- Sends real HTML/plain-text emails via SMTP (e.g. Gmail App Password, Outlook, AWS SES)
  whenever SMTP_HOST, SMTP_USER, and SMTP_PASSWORD are set in backend/.env.
- If SMTP credentials are NOT yet configured, it honestly logs the email in the
  `email_logs` table with status `queued_smtp_not_configured` (never fakes inbox delivery).
- Runs a background APScheduler job every 60 seconds that finds upcoming appointments
  within `REMINDER_LEAD_HOURS` (default 2 hours -> e.g. 12:00 PM for a 2:00 PM slot)
  and automatically dispatches reminders.
"""
import logging
import smtplib
import time
from datetime import datetime, timedelta
from email.message import EmailMessage
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import SessionLocal
from app.database.models import Appointment, Doctor, EmailLog, Notification, Patient
from app.utils.serializers import format_time_12h

logger = logging.getLogger("mediflow.email")
_scheduler: Optional[BackgroundScheduler] = None


def smtp_is_configured() -> bool:
    return bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)


def get_smtp_status() -> dict:
    return {
        "configured": smtp_is_configured(),
        "smtpHost": settings.smtp_host or "",
        "smtpPort": settings.smtp_port,
        "smtpFrom": settings.smtp_from or settings.smtp_user or "",
        "reminderLeadHours": settings.reminder_lead_hours,
        "sendBookingEmail": settings.send_booking_email,
        "schedulerRunning": bool(_scheduler and _scheduler.running),
        "message": (
            f"SMTP live via {settings.smtp_host}. Reminders dispatch {settings.reminder_lead_hours}h before each slot."
            if smtp_is_configured()
            else (
                "SMTP credentials not set in backend/.env yet. Emails are logged honestly as "
                "'queued_smtp_not_configured' until you add SMTP_HOST, SMTP_USER, and SMTP_PASSWORD."
            )
        ),
    }


def _send_via_smtp(to_email: str, subject: str, body_text: str) -> tuple[str, str]:
    if not smtp_is_configured():
        return (
            "queued_smtp_not_configured",
            "Add SMTP_HOST, SMTP_USER, and SMTP_PASSWORD to backend/.env for real inbox delivery.",
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from or settings.smtp_user
    msg["To"] = to_email
    msg.set_content(body_text)

    try:
        if settings.smtp_port == 465:
            with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=12) as server:
                server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=12) as server:
                if settings.smtp_use_tls:
                    server.starttls()
                server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
        return "sent", f"Delivered via {settings.smtp_host}:{settings.smtp_port}"
    except Exception as exc:
        logger.warning("SMTP send failed to %s: %s", to_email, exc)
        return "failed", str(exc)


def log_and_send_email(
    db: Session,
    recipient_email: str,
    recipient_name: str,
    subject: str,
    body_text: str,
    email_type: str = "reminder",
    appointment_id: Optional[str] = None,
) -> EmailLog:
    status, detail = _send_via_smtp(recipient_email, subject, body_text)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    log = EmailLog(
        id=f"mail-{int(time.time() * 1000)}-{abs(hash(recipient_email)) % 1000}",
        appointment_id=appointment_id,
        recipient_email=recipient_email,
        recipient_name=recipient_name,
        subject=subject,
        email_type=email_type,
        status=status,
        detail=detail,
        sent_at=now_str,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


def send_appointment_email(
    db: Session,
    appointment: Appointment,
    email_type: str = "reminder",
) -> EmailLog | None:
    patient = db.query(Patient).filter(Patient.id == appointment.patient_id).first()
    doctor = db.query(Doctor).filter(Doctor.id == appointment.doctor_id).first()
    if not patient or not patient.email:
        return None

    time_label = format_time_12h(appointment.time)
    doc_name = doctor.name if doctor else appointment.doctor_id
    room = doctor.room if doctor else "Reception Desk"

    if email_type == "booking":
        subject = f"Appointment Confirmed — {appointment.date} at {time_label} | {settings.clinic_name}"
        intro = "Your outpatient appointment has been confirmed."
    else:
        subject = f"Appointment Reminder — {appointment.date} at {time_label} | {settings.clinic_name}"
        intro = (
            f"This is a friendly reminder for your upcoming appointment "
            f"(scheduled reminder window: {settings.reminder_lead_hours} hour(s) before your slot)."
        )

    body = (
        f"Namaste {patient.full_name},\n\n"
        f"{intro}\n\n"
        f"Clinic: {settings.clinic_name}\n"
        f"Doctor: {doc_name} ({appointment.department})\n"
        f"OPD Room: {room}\n"
        f"Date: {appointment.date}\n"
        f"Time: {time_label} IST\n"
        f"Reference ID: {appointment.id}\n\n"
        "Please arrive 10–15 minutes early for front-desk check-in.\n"
        "To reschedule or cancel, please contact our front desk at +91 80 4120 1000.\n\n"
        "Regards,\n"
        "MediFlow AI Front Desk Operations\n"
        "(Automated administrative notification — not medical advice.)"
    )
    return log_and_send_email(
        db=db,
        recipient_email=patient.email,
        recipient_name=patient.full_name,
        subject=subject,
        body_text=body,
        email_type=email_type,
        appointment_id=appointment.id,
    )


def process_due_reminders() -> dict:
    """Scan upcoming appointments within REMINDER_LEAD_HOURS and dispatch reminders."""
    db = SessionLocal()
    dispatched = 0
    now = datetime.now()
    lead_window = timedelta(hours=settings.reminder_lead_hours)

    try:
        candidates = (
            db.query(Appointment)
            .filter(
                Appointment.status.in_(["Booked", "Confirmed", "Pending"]),
                Appointment.reminder_sent.is_(False),
                Appointment.date >= now.date().isoformat(),
            )
            .all()
        )
        for apt in candidates:
            try:
                apt_dt = datetime.strptime(f"{apt.date} {apt.time}", "%Y-%m-%d %H:%M")
            except ValueError:
                continue
            time_until = apt_dt - now
            # Send if appointment is in the future and within reminder lead window (e.g. 2h before)
            if timedelta(minutes=-5) <= time_until <= lead_window:
                log = send_appointment_email(db, apt, email_type="reminder")
                apt.reminder_sent = True
                apt.reminder_sent_at = now.strftime("%Y-%m-%d %H:%M")
                if apt.status == "Pending":
                    apt.status = "Confirmed"
                db.add(
                    Notification(
                        id=f"notif-mail-{int(time.time() * 1000)}-{dispatched}",
                        title="Auto Email Reminder Triggered",
                        detail=(
                            f"Reminder for {apt.id} ({apt.date} {format_time_12h(apt.time)}) — "
                            f"status: {log.status if log else 'skipped'}."
                        ),
                        time="Just now",
                        unread=True,
                        type="info" if (log and log.status == "sent") else "warning",
                    )
                )
                db.commit()
                dispatched += 1
    except Exception as exc:
        logger.exception("Error in reminder scheduler: %s", exc)
    finally:
        db.close()

    return {"checkedAt": now.strftime("%Y-%m-%d %H:%M:%S"), "dispatched": dispatched}


def start_email_scheduler() -> None:
    global _scheduler
    if not settings.enable_email_scheduler:
        return
    if _scheduler and _scheduler.running:
        return
    _scheduler = BackgroundScheduler()
    _scheduler.add_job(process_due_reminders, "interval", seconds=60, id="auto_email_reminders", replace_existing=True)
    _scheduler.start()
    logger.info("Email reminder scheduler started (interval=60s, lead=%sh).", settings.reminder_lead_hours)


def stop_email_scheduler() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
        _scheduler = None

