"""Appointment CRUD, RBAC scoping, conflict detection, reschedule, cancel, and real email reminders."""
import random
import time
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import get_db
from app.database.models import Appointment, Doctor, Notification, Patient, User
from app.schemas.schemas import (
    AppointmentCancel,
    AppointmentCreate,
    AppointmentOut,
    AppointmentReschedule,
    AppointmentUpdate,
    VALID_STATUSES,
)
from app.services.auth_service import get_optional_user, require_roles
from app.services.email_service import send_appointment_email
from app.utils.serializers import diff_days, serialize_appointment

router = APIRouter(prefix="/api/appointments", tags=["Appointments"])


def _has_conflict(
    db: Session, doctor_id: str, date_str: str, time_str: str, exclude_id: Optional[str] = None
) -> bool:
    query = db.query(Appointment).filter(
        Appointment.doctor_id == doctor_id,
        Appointment.date == date_str,
        Appointment.time == time_str,
        Appointment.status.in_(["Booked", "Confirmed", "Pending"]),
    )
    if exclude_id:
        query = query.filter(Appointment.id != exclude_id)
    return query.first() is not None


@router.get("", response_model=list[AppointmentOut])
def list_appointments(
    date: Optional[str] = Query(default=None),
    doctorId: Optional[str] = Query(default=None),
    patientId: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    query = db.query(Appointment)
    # Doctor role strictly sees only their own appointments
    if current_user and current_user.role == "doctor" and current_user.doctor_id:
        query = query.filter(Appointment.doctor_id == current_user.doctor_id)
    elif doctorId:
        query = query.filter(Appointment.doctor_id == doctorId)

    if date:
        query = query.filter(Appointment.date == date)
    if patientId:
        query = query.filter(Appointment.patient_id == patientId)
    if department and department != "All":
        query = query.filter(Appointment.department == department)
    if status_filter and status_filter != "All":
        query = query.filter(Appointment.status == status_filter)
    rows = query.order_by(Appointment.date.desc(), Appointment.time.asc()).offset(skip).limit(limit).all()
    return [serialize_appointment(a) for a in rows]


@router.get("/check-conflict")
def check_conflict(
    doctorId: str,
    date: str,
    time_slot: str = Query(..., alias="time"),
    excludeId: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return {"conflict": _has_conflict(db, doctorId, date, time_slot, excludeId)}


@router.get("/{appointment_id}", response_model=AppointmentOut)
def get_appointment(
    appointment_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    if current_user and current_user.role == "doctor" and current_user.doctor_id != apt.doctor_id:
        raise HTTPException(status_code=403, detail="Doctors can only view their own appointments.")
    return serialize_appointment(apt)


@router.post("", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: AppointmentCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    patient = db.query(Patient).filter(Patient.id == payload.patientId).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    doctor = db.query(Doctor).filter(Doctor.id == payload.doctorId).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    if _has_conflict(db, payload.doctorId, payload.date, payload.time):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Slot conflict detected: this time slot is already booked.",
        )

    lead = max(0, diff_days(settings.today, payload.date))
    apt_id = f"APT-{random.randint(4100, 9999)}-{int(time.time()) % 1000}"
    apt = Appointment(
        id=apt_id,
        patient_id=patient.id,
        doctor_id=doctor.id,
        department=payload.department or doctor.department,
        date=payload.date,
        time=payload.time,
        status="Booked",
        visit_reason=payload.visitReason,
        reminder_preference=payload.reminderPreference,
        reminder_sent=False,  # Scheduler sends reminder REMINDER_LEAD_HOURS before slot
        lead_time_days=lead,
        notes=payload.notes.strip() or "Scheduled via MediFlow AI Desk.",
    )
    db.add(apt)
    db.add(
        Notification(
            id=f"notif-{int(time.time() * 1000)}",
            title="Appointment Booked",
            detail=f"{patient.full_name} • {doctor.name} ({payload.date} {payload.time})",
            time="Just now",
            unread=True,
            type="success",
        )
    )
    db.commit()
    db.refresh(apt)

    # Dispatch booking confirmation email (sent via SMTP if configured, else logged honestly)
    if settings.send_booking_email and "email" in (payload.reminderPreference or "email").lower():
        send_appointment_email(db, apt, email_type="booking")

    return serialize_appointment(apt)


@router.put("/{appointment_id}", response_model=AppointmentOut)
def update_appointment(
    appointment_id: str,
    payload: AppointmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "staff", "doctor")),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    if current_user.role == "doctor" and current_user.doctor_id != apt.doctor_id:
        raise HTTPException(status_code=403, detail="Doctors can only update their own appointments.")

    updates = payload.model_dump(exclude_unset=True)
    if "status" in updates and updates["status"] not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {VALID_STATUSES}.")
    mapping = {
        "status": "status",
        "visitReason": "visit_reason",
        "reminderPreference": "reminder_preference",
        "reminderSent": "reminder_sent",
        "notes": "notes",
    }
    for k, v in updates.items():
        setattr(apt, mapping[k], v)
    db.commit()
    db.refresh(apt)
    return serialize_appointment(apt)


@router.post("/{appointment_id}/reschedule", response_model=AppointmentOut)
def reschedule_appointment(
    appointment_id: str,
    payload: AppointmentReschedule,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    target_doc_id = payload.doctorId or apt.doctor_id
    doc = db.query(Doctor).filter(Doctor.id == target_doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Target doctor not found.")
    if _has_conflict(db, target_doc_id, payload.date, payload.time, exclude_id=appointment_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot reschedule: selected time slot is already occupied.",
        )

    apt.doctor_id = target_doc_id
    apt.department = doc.department
    apt.date = payload.date
    apt.time = payload.time
    apt.status = "Confirmed"
    apt.reminder_sent = False  # Re-enable automated reminder for new slot time
    apt.lead_time_days = max(0, diff_days(settings.today, payload.date))
    apt.notes = f"Rescheduled to {payload.date} {payload.time}."
    db.commit()
    db.refresh(apt)
    return serialize_appointment(apt)


@router.post("/{appointment_id}/cancel", response_model=AppointmentOut)
def cancel_appointment(
    appointment_id: str,
    payload: AppointmentCancel,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    apt.status = "Cancelled"
    apt.notes = payload.reason
    db.commit()
    db.refresh(apt)
    return serialize_appointment(apt)


@router.post("/{appointment_id}/reminder", response_model=AppointmentOut)
def send_reminder(
    appointment_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")

    log = send_appointment_email(db, apt, email_type="reminder")
    apt.reminder_sent = True
    apt.reminder_sent_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    if apt.status == "Pending":
        apt.status = "Confirmed"
    db.add(
        Notification(
            id=f"notif-rem-{int(time.time() * 1000)}",
            title="Reminder Email Processed",
            detail=f"{apt.id} -> {log.recipient_email if log else 'patient'} ({log.status if log else 'skipped'})",
            time="Just now",
            unread=True,
            type="success" if (log and log.status == "sent") else "warning",
        )
    )
    db.commit()
    db.refresh(apt)
    return serialize_appointment(apt)


@router.delete("/{appointment_id}")
def delete_appointment(
    appointment_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    apt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    db.delete(apt)
    db.commit()
    return {"message": f"Appointment {appointment_id} deleted."}
