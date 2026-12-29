"""Patient CRUD API endpoints."""
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import get_db
from app.database.models import Appointment, Notification, Patient, User
from app.schemas.schemas import PatientCreate, PatientNotesUpdate, PatientOut, PatientUpdate
from app.services.analytics_service import calculate_patient_attendance
from app.services.auth_service import require_roles
from app.utils.serializers import serialize_appointment, serialize_patient

router = APIRouter(prefix="/api/patients", tags=["Patients"])


@router.get("", response_model=list[PatientOut])
def list_patients(
    search: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    query = db.query(Patient)
    if department and department != "All":
        query = query.filter(Patient.preferred_department == department)
    patients = query.order_by(Patient.created_at.desc()).all()
    if search:
        q = search.strip().lower()
        patients = [
            p for p in patients
            if q in p.full_name.lower()
            or q in p.code.lower()
            or q in p.phone.lower()
            or q in p.email.lower()
        ]
    return [serialize_patient(p) for p in patients[skip : skip + limit]]


@router.get("/{patient_id}")
def get_patient(patient_id: str, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    appts = db.query(Appointment).filter(Appointment.patient_id == patient_id).all()
    data = serialize_patient(patient)
    data["attendanceStats"] = calculate_patient_attendance(patient_id, appts)
    data["appointments"] = [serialize_appointment(a) for a in sorted(appts, key=lambda x: (x.date, x.time), reverse=True)]
    return data


@router.post("", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    count = db.query(Patient).count()
    patient_id = f"PAT-{int(time.time() * 1000)}"
    code = f"PT-{2041 + count}"
    emergency_contact = (
        f"{payload.emergencyContactName.strip()} • {payload.emergencyContactPhone.strip()}"
        if payload.emergencyContactName
        else "On File"
    )
    patient = Patient(
        id=patient_id,
        code=code,
        full_name=payload.fullName.strip(),
        dob=payload.dob,
        age=payload.age,
        gender=payload.gender,
        phone=payload.phone.strip(),
        email=payload.email.lower().strip(),
        address=payload.address.strip() or "On File",
        emergency_contact_name=payload.emergencyContactName.strip(),
        emergency_contact_phone=payload.emergencyContactPhone.strip(),
        emergency_contact=emergency_contact,
        preferred_department=payload.preferredDepartment,
        admin_notes=payload.adminNotes.strip() or "Registered via MediFlow AI API.",
        avatar=payload.avatar,
        registered_at=settings.today,
    )
    db.add(patient)
    db.add(
        Notification(
            id=f"notif-{int(time.time() * 1000)}",
            title="New Patient Registered",
            detail=f"{patient.full_name} added to {patient.preferred_department} directory.",
            time="Just now",
            unread=True,
            type="success",
        )
    )
    db.commit()
    db.refresh(patient)
    return serialize_patient(patient)


@router.put("/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: str,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    mapping = {
        "fullName": "full_name",
        "phone": "phone",
        "email": "email",
        "address": "address",
        "emergencyContactName": "emergency_contact_name",
        "emergencyContactPhone": "emergency_contact_phone",
        "preferredDepartment": "preferred_department",
        "adminNotes": "admin_notes",
        "avatar": "avatar",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(patient, mapping[k], v)
    patient.emergency_contact = f"{patient.emergency_contact_name} • {patient.emergency_contact_phone}"

    db.commit()
    db.refresh(patient)
    return serialize_patient(patient)


@router.patch("/{patient_id}/notes", response_model=PatientOut)
def update_patient_notes(patient_id: str, payload: PatientNotesUpdate, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    patient.admin_notes = payload.adminNotes
    db.commit()
    db.refresh(patient)
    return serialize_patient(patient)


@router.delete("/{patient_id}", status_code=status.HTTP_200_OK)
def delete_patient(
    patient_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    active_appts = db.query(Appointment).filter(Appointment.patient_id == patient_id).count()
    if active_appts > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete patient with existing appointment records.",
        )
    db.delete(patient)
    db.commit()
    return {"message": f"Patient {patient_id} deleted."}

