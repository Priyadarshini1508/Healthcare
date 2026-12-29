"""ORM serializers and date/time normalization helpers."""
import re
from datetime import date, datetime, timedelta
from typing import Optional

from app.database.models import Appointment, CsvImportLog, Doctor, EmailLog, Notification, Patient, User


def serialize_user(u: User) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "fullName": u.full_name,
        "role": u.role,
        "doctorId": u.doctor_id,
        "isActive": u.is_active,
    }


def serialize_patient(p: Patient) -> dict:
    return {
        "id": p.id,
        "code": p.code,
        "fullName": p.full_name,
        "dob": p.dob,
        "age": p.age,
        "gender": p.gender,
        "phone": p.phone,
        "email": p.email,
        "address": p.address or "On File",
        "emergencyContactName": p.emergency_contact_name or "Emergency Contact",
        "emergencyContactPhone": p.emergency_contact_phone or "",
        "emergencyContact": p.emergency_contact or "On File",
        "preferredDepartment": p.preferred_department,
        "adminNotes": p.admin_notes or "",
        "avatar": p.avatar or "",
        "registeredAt": p.registered_at,
    }


def serialize_doctor(d: Doctor) -> dict:
    return {
        "id": d.id,
        "name": d.name,
        "department": d.department,
        "specialization": d.specialization,
        "room": d.room,
        "phone": d.phone or "",
        "email": d.email or "",
        "workingDays": d.working_days or [],
        "shiftStart": d.shift_start,
        "shiftEnd": d.shift_end,
        "available": d.available,
        "experienceYears": d.experience_years,
        "photo": d.photo or "",
        "dailyCapacity": d.daily_capacity,
    }


def serialize_appointment(a: Appointment) -> dict:
    return {
        "id": a.id,
        "patientId": a.patient_id,
        "doctorId": a.doctor_id,
        "department": a.department,
        "date": a.date,
        "time": a.time,
        "status": a.status,
        "visitReason": a.visit_reason or "Routine Scheduled Follow-Up",
        "leadTimeDays": a.lead_time_days,
        "reminderSent": a.reminder_sent,
        "reminderSentAt": a.reminder_sent_at,
        "reminderPreference": a.reminder_preference or "Email + SMS",
        "notes": a.notes or "",
    }


def serialize_email_log(log: EmailLog) -> dict:
    return {
        "id": log.id,
        "appointmentId": log.appointment_id,
        "recipientEmail": log.recipient_email,
        "recipientName": log.recipient_name or "",
        "subject": log.subject,
        "emailType": log.email_type,
        "status": log.status,
        "detail": log.detail or "",
        "sentAt": log.sent_at,
    }


def serialize_csv_log(log: CsvImportLog) -> dict:
    return {
        "id": log.id,
        "fileName": log.file_name,
        "timestamp": log.timestamp,
        "totalRows": log.total_rows,
        "validatedRows": log.validated_rows,
        "duplicatesRemoved": log.duplicates_removed,
        "invalidRows": log.invalid_rows,
        "normalizedFields": log.normalized_fields,
        "status": log.status,
        "storageLocation": log.storage_location or "local",
    }


def serialize_notification(n: Notification) -> dict:
    return {
        "id": n.id,
        "title": n.title,
        "detail": n.detail,
        "time": n.time,
        "unread": n.unread,
        "type": n.type,
    }


def diff_days(from_date_str: str, to_date_str: str) -> int:
    try:
        d1 = date.fromisoformat(from_date_str)
        d2 = date.fromisoformat(to_date_str)
        return (d2 - d1).days
    except (ValueError, TypeError):
        return 0


def add_days(date_str: str, days: int) -> str:
    dt = date.fromisoformat(date_str) + timedelta(days=days)
    return dt.isoformat()


def get_day_short_name(date_str: str) -> str:
    try:
        dt = date.fromisoformat(date_str)
        return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][dt.weekday()]
    except (ValueError, TypeError):
        return "Mon"


def get_weekday_index(date_str: str) -> int:
    try:
        return date.fromisoformat(date_str).weekday()
    except (ValueError, TypeError):
        return 0


def format_time_12h(time24: str) -> str:
    try:
        h, m = time24.split(":")
        hour = int(h)
        suffix = "PM" if hour >= 12 else "AM"
        h12 = 12 if hour % 12 == 0 else hour % 12
        return f"{h12}:{m} {suffix}"
    except Exception:
        return time24


def normalize_date_input(raw: Optional[str]) -> Optional[str]:
    s = (raw or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        try:
            date.fromisoformat(s)
            return s
        except ValueError:
            return None
    slash = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", s)
    if slash:
        mm, dd, yyyy = int(slash.group(1)), int(slash.group(2)), int(slash.group(3))
        try:
            return date(yyyy, mm, dd).isoformat()
        except ValueError:
            return None
    dash = re.match(r"^(\d{1,2})-(\d{1,2})-(\d{4})$", s)
    if dash:
        dd, mm, yyyy = int(dash.group(1)), int(dash.group(2)), int(dash.group(3))
        try:
            return date(yyyy, mm, dd).isoformat()
        except ValueError:
            return None
    return None


def normalize_time_input(raw: Optional[str]) -> Optional[str]:
    s = (raw or "").strip().upper()
    m24 = re.match(r"^(\d{1,2}):(\d{2})(?::\d{2})?$", s)
    if m24:
        hh, mm = int(m24.group(1)), int(m24.group(2))
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            return f"{hh:02d}:{mm:02d}"
        return None
    m12 = re.match(r"^(\d{1,2}):(\d{2})\s*(AM|PM)$", s)
    if m12:
        hh, mm, period = int(m12.group(1)), int(m12.group(2)), m12.group(3)
        if not (1 <= hh <= 12 and 0 <= mm <= 59):
            return None
        if period == "PM" and hh < 12:
            hh += 12
        if period == "AM" and hh == 12:
            hh = 0
        return f"{hh:02d}:{mm:02d}"
    return None


def parse_hour(time24: str) -> int:
    try:
        return int(time24.split(":")[0])
    except Exception:
        return 9


def now_timestamp(clinic_today: str) -> str:
    return f"{clinic_today} {datetime.now().strftime('%H:%M')}"

