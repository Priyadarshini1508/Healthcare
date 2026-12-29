"""Pandas-based ETL Pipeline: Extract -> Validate -> Clean -> Normalize -> Transform -> Load."""
import io
import time

import pandas as pd
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import Appointment, CsvImportLog, Doctor, Notification, Patient
from app.services.s3_service import save_file
from app.utils.serializers import (
    diff_days,
    normalize_date_input,
    normalize_time_input,
    now_timestamp,
)

VALID_STATUSES = {"Completed", "Booked", "Confirmed", "Cancelled", "Missed", "Pending"}


def _clean_col_names(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    return df


def preview_csv_pipeline(csv_text: str, db: Session) -> dict:
    """
    Extract CSV text with Pandas, validate rows, normalize date/time formats,
    and identify duplicates against both the DB and within the file itself.
    """
    text = (csv_text or "").strip()
    if not text:
        return {
            "error": "CSV file is empty.",
            "totalRows": 0,
            "validRows": [],
            "invalidRows": [],
            "duplicateRows": [],
            "normalizedCount": 0,
        }

    try:
        df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    except Exception as exc:
        return {
            "error": f"Failed to parse CSV: {exc}",
            "totalRows": 0,
            "validRows": [],
            "invalidRows": [],
            "duplicateRows": [],
            "normalizedCount": 0,
        }

    df = _clean_col_names(df)
    if df.empty:
        return {
            "error": "CSV must contain a header row and at least one data row.",
            "totalRows": 0,
            "validRows": [],
            "invalidRows": [],
            "duplicateRows": [],
            "normalizedCount": 0,
        }

    doctors = db.query(Doctor).all()
    patients = db.query(Patient).all()
    existing_keys = {
        f"{a.doctor_id}|{a.date}|{a.time}"
        for a in db.query(Appointment.doctor_id, Appointment.date, Appointment.time).all()
    }
    seen_keys = set(existing_keys)

    valid_rows = []
    invalid_rows = []
    duplicate_rows = []
    normalized_count = 0

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        patient_name = (
            row.get("patient_name") or row.get("patient") or row.get("name") or ""
        ).strip()
        doctor_name = (row.get("doctor_name") or row.get("doctor") or "").strip()
        department = (row.get("department") or "").strip()
        raw_date = (row.get("date") or row.get("appointment_date") or "").strip()
        raw_time = (row.get("time") or row.get("appointment_time") or "").strip()
        raw_status = (row.get("status") or "Booked").strip()
        visit_reason = (row.get("visit_reason") or "Routine Scheduled Follow-Up").strip()

        norm_date = normalize_date_input(raw_date)
        norm_time = normalize_time_input(raw_time)

        if not patient_name or not norm_date or not norm_time:
            reason = (
                "Missing patient name"
                if not patient_name
                else ("Invalid or missing date" if not norm_date else "Invalid or missing time")
            )
            invalid_rows.append({
                "rowNumber": row_num,
                "patientName": patient_name or "Unknown",
                "rawDate": raw_date,
                "rawTime": raw_time,
                "reason": reason,
            })
            continue

        if norm_date != raw_date or norm_time != raw_time:
            normalized_count += 1

        matched_doc = next(
            (
                d for d in doctors
                if (doctor_name and doctor_name.lower() in d.name.lower())
                or (department and d.department.lower() == department.lower())
            ),
            doctors[0] if doctors else None,
        )
        if not matched_doc:
            invalid_rows.append({
                "rowNumber": row_num,
                "patientName": patient_name,
                "rawDate": raw_date,
                "rawTime": raw_time,
                "reason": "No matching doctor found in clinic directory",
            })
            continue

        dedup_key = f"{matched_doc.id}|{norm_date}|{norm_time}"
        if dedup_key in seen_keys:
            duplicate_rows.append({
                "rowNumber": row_num,
                "patientName": patient_name,
                "doctorName": matched_doc.name,
                "date": norm_date,
                "time": norm_time,
            })
            continue
        seen_keys.add(dedup_key)

        matched_patient = next(
            (p for p in patients if p.full_name.lower() == patient_name.lower()),
            None,
        )
        status_val = raw_status if raw_status in VALID_STATUSES else "Booked"

        valid_rows.append({
            "rowNumber": row_num,
            "patientName": patient_name,
            "matchedPatientId": matched_patient.id if matched_patient else None,
            "doctorId": matched_doc.id,
            "doctorName": matched_doc.name,
            "department": department or matched_doc.department,
            "date": norm_date,
            "time": norm_time,
            "status": status_val,
            "visitReason": visit_reason or "Routine Scheduled Follow-Up",
        })

    # Compute daily & department aggregates from valid rows using Pandas
    daily_aggregates = {}
    department_aggregates = {}
    if valid_rows:
        vdf = pd.DataFrame(valid_rows)
        daily_aggregates = vdf.groupby("date").size().to_dict()
        department_aggregates = vdf.groupby("department").size().to_dict()

    return {
        "error": None,
        "totalRows": int(len(df)),
        "validRows": valid_rows,
        "invalidRows": invalid_rows,
        "duplicateRows": duplicate_rows,
        "normalizedCount": normalized_count,
        "aggregates": {
            "byDate": daily_aggregates,
            "byDepartment": department_aggregates,
        },
    }


def load_csv_pipeline(csv_text: str, file_name: str, db: Session) -> dict:
    """Execute full Extract -> Transform -> Load (to SQL + optional S3) + Audit Log."""
    preview = preview_csv_pipeline(csv_text, db)
    if preview["error"]:
        return {"error": preview["error"], "preview": preview}

    storage_backend, storage_uri = save_file(
        csv_text.encode("utf-8"), file_name, category="uploads"
    )

    patient_count = db.query(Patient).count()
    created_patients: dict[str, Patient] = {}
    inserted_appointments = 0
    ts_ms = int(time.time() * 1000)

    for idx, row in enumerate(preview["validRows"]):
        pid = row["matchedPatientId"]
        if not pid:
            key = row["patientName"].lower()
            if key in created_patients:
                pid = created_patients[key].id
            else:
                patient_count += 1
                pid = f"PAT-CSV-{ts_ms}-{idx}"
                new_pat = Patient(
                    id=pid,
                    code=f"PT-{2041 + patient_count}",
                    full_name=row["patientName"],
                    dob="1990-01-15",
                    age=36,
                    gender="Other",
                    phone="+1 (555) 400-1000",
                    email=f"{row['patientName'].lower().replace(' ', '.')}@example.com",
                    address="On File",
                    emergency_contact_name="On File",
                    emergency_contact_phone="",
                    emergency_contact="On File",
                    preferred_department=row["department"],
                    admin_notes=f"Ingested via ETL pipeline from {file_name}",
                    avatar="",
                    registered_at=settings.today,
                )
                db.add(new_pat)
                created_patients[key] = new_pat

        db.add(
            Appointment(
                id=f"APT-CSV-{ts_ms}-{idx}",
                patient_id=pid,
                doctor_id=row["doctorId"],
                department=row["department"],
                date=row["date"],
                time=row["time"],
                status=row["status"],
                visit_reason=row["visitReason"],
                reminder_preference="SMS + Email",
                reminder_sent=True,
                lead_time_days=max(0, abs(diff_days(settings.today, row["date"]))),
                notes=f"Imported via ETL pipeline from {file_name}",
            )
        )
        inserted_appointments += 1

    log_entry = CsvImportLog(
        id=f"csv-{ts_ms}",
        file_name=file_name,
        timestamp=now_timestamp(settings.today),
        total_rows=preview["totalRows"],
        validated_rows=len(preview["validRows"]),
        duplicates_removed=len(preview["duplicateRows"]),
        invalid_rows=len(preview["invalidRows"]),
        normalized_fields=preview["normalizedCount"],
        status="Aggregated & Synced",
        storage_location=f"{storage_backend}:{storage_uri}",
    )
    db.add(log_entry)
    db.add(
        Notification(
            id=f"notif-{ts_ms}",
            title="CSV Data Imported",
            detail=f"{file_name}: {inserted_appointments} records synced ({len(preview['duplicateRows'])} duplicates removed).",
            time="Just now",
            unread=True,
            type="success",
        )
    )
    db.commit()

    return {
        "error": None,
        "insertedAppointments": inserted_appointments,
        "createdPatients": len(created_patients),
        "storageBackend": storage_backend,
        "storageLocation": storage_uri,
        "logId": log_entry.id,
        "preview": preview,
    }

