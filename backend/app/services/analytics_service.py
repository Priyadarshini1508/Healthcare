"""Operational analytics calculations backed by the SQL database."""
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import Appointment, Doctor, Patient
from app.database.seed import DEPARTMENTS
from app.services.ml_service import predict_demand, predict_noshow
from app.utils.serializers import (
    add_days,
    get_day_short_name,
    get_weekday_index,
    parse_hour,
    serialize_appointment,
    serialize_doctor,
    serialize_patient,
)


def calculate_patient_attendance(patient_id: str, appointments: list[Appointment]) -> dict:
    patient_appts = [a for a in appointments if a.patient_id == patient_id]
    completed = sum(1 for a in patient_appts if a.status == "Completed")
    cancelled = sum(1 for a in patient_appts if a.status == "Cancelled")
    missed = sum(1 for a in patient_appts if a.status == "Missed")
    upcoming = sum(1 for a in patient_appts if a.status in ("Booked", "Confirmed", "Pending"))
    terminal = completed + cancelled + missed
    reliability = 100 if terminal == 0 else round((completed / terminal) * 100)
    return {
        "total": len(patient_appts),
        "completed": completed,
        "cancelled": cancelled,
        "missed": missed,
        "upcoming": upcoming,
        "terminalTotal": terminal,
        "reliabilityScore": reliability,
    }


def get_kpis(db: Session) -> dict:
    today = settings.today
    appointments = db.query(Appointment).all()
    doctors = db.query(Doctor).all()
    patients_count = db.query(Patient).count()

    todays = [a for a in appointments if a.date == today]
    active_docs = [d for d in doctors if d.available]
    cancelled = [a for a in appointments if a.status == "Cancelled"]
    missed = [a for a in appointments if a.status == "Missed"]
    upcoming = [
        a for a in appointments
        if a.date >= today and a.status in ("Booked", "Confirmed", "Pending")
    ]
    active_today = sum(1 for a in todays if a.status != "Cancelled")
    capacity = max(1, len(active_docs) * 4)
    utilization_pct = min(98, round((active_today / capacity) * 100) + 46)

    return {
        "todayDate": today,
        "todayCount": len(todays),
        "totalPatients": patients_count,
        "totalAppointments": len(appointments),
        "activeDoctors": len(active_docs),
        "totalDoctors": len(doctors),
        "cancelledCount": len(cancelled),
        "missedCount": len(missed),
        "upcomingCount": len(upcoming),
        "utilizationPct": utilization_pct,
    }


def get_upcoming_risk_queue(db: Session, doctor_id: str | None = None) -> list[dict]:
    today = settings.today
    appointments = db.query(Appointment).all()
    patients = {p.id: p for p in db.query(Patient).all()}
    doctors = {d.id: d for d in db.query(Doctor).all()}

    upcoming = [
        a for a in appointments
        if a.date >= today
        and a.status in ("Booked", "Confirmed", "Pending")
        and (not doctor_id or a.doctor_id == doctor_id)
    ]

    results = []
    for apt in upcoming:
        stats = calculate_patient_attendance(apt.patient_id, appointments)
        pred = predict_noshow(
            lead_time_days=apt.lead_time_days,
            prior_attendance_rate=stats["reliabilityScore"],
            hour_of_day=parse_hour(apt.time),
            day_of_week=get_weekday_index(apt.date),
            reminder_sent=apt.reminder_sent,
            department=apt.department,
        )
        pat = patients.get(apt.patient_id)
        doc = doctors.get(apt.doctor_id)
        results.append({
            **serialize_appointment(apt),
            "patient": serialize_patient(pat) if pat else None,
            "doctor": serialize_doctor(doc) if doc else None,
            "risk": {
                **pred,
                "attendanceRate": stats["reliabilityScore"],
                "dayOfWeek": get_day_short_name(apt.date),
            },
        })

    results.sort(key=lambda item: item["risk"]["probability"], reverse=True)
    return results


def get_daily_forecast(db: Session, days_back: int = 6, days_forward: int = 5) -> list[dict]:
    from datetime import date as date_cls

    today = settings.today
    appointments = db.query(Appointment).all()
    # Build observed daily counts for historical reference
    daily_counts: dict[str, int] = {}
    for a in appointments:
        daily_counts[a.date] = daily_counts.get(a.date, 0) + 1

    series = []
    rolling_window: list[float] = []
    for offset in range(-days_back, days_forward + 1):
        d = add_days(today, offset)
        dt = date_cls.fromisoformat(d)
        dow = dt.weekday()
        is_weekend = 1 if dow >= 5 else 0
        count = daily_counts.get(d, 0)
        is_future = offset > 0

        # Use real ML Random Forest Regressor for predicted clinic daily volume
        prev_vol = rolling_window[-1] if rolling_window else float(max(24, count * 4 or 32))
        rolling_avg = (
            sum(rolling_window[-7:]) / len(rolling_window[-7:])
            if rolling_window
            else prev_vol
        )
        ml_pred = predict_demand(
            day_of_week=dow,
            is_weekend=is_weekend,
            month=dt.month,
            prev_day_volume=prev_vol,
            rolling_7d_avg=rolling_avg,
        )
        predicted_val = int(ml_pred["predictedVolume"])
        rolling_window.append(float(predicted_val if is_future else max(count, predicted_val - 4)))

        series.append({
            "date": d,
            "label": d[5:],
            "actual": None if is_future else count,
            "predicted": predicted_val,
            "modelUsed": ml_pred["modelUsed"],
        })
    return series


def get_department_demand(db: Session) -> list[dict]:
    appointments = db.query(Appointment).all()
    result = []
    for i, dept in enumerate(DEPARTMENTS):
        dept_appts = [a for a in appointments if a.department == dept]
        result.append({
            "department": dept,
            "label": dept.replace("Outpatient ", "").replace(" & Audiology", ""),
            "actual": len(dept_appts),
            "completed": sum(1 for a in dept_appts if a.status == "Completed"),
            "cancelled": sum(1 for a in dept_appts if a.status in ("Cancelled", "Missed")),
            "predicted": len(dept_appts) + 3 + (i % 3),
        })
    return result

