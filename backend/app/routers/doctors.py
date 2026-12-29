"""Doctor CRUD & availability API endpoints."""
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import Appointment, Doctor, Notification, User
from app.database.seed import STANDARD_TIME_SLOTS
from app.schemas.schemas import DoctorCreate, DoctorOut, DoctorUpdate
from app.services.auth_service import require_roles
from app.utils.serializers import serialize_appointment, serialize_doctor

router = APIRouter(prefix="/api/doctors", tags=["Doctors"])


@router.get("", response_model=list[DoctorOut])
def list_doctors(
    search: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    onlyAvailable: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    query = db.query(Doctor)
    if department and department != "All":
        query = query.filter(Doctor.department == department)
    if onlyAvailable:
        query = query.filter(Doctor.available.is_(True))
    doctors = query.order_by(Doctor.id.asc()).all()
    if search:
        q = search.strip().lower()
        doctors = [
            d for d in doctors
            if q in d.name.lower()
            or q in d.specialization.lower()
            or q in d.department.lower()
            or q in d.room.lower()
        ]
    return [serialize_doctor(d) for d in doctors]


@router.get("/{doctor_id}")
def get_doctor(doctor_id: str, db: Session = Depends(get_db)):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    appts = db.query(Appointment).filter(Appointment.doctor_id == doctor_id).all()
    data = serialize_doctor(doc)
    data["appointments"] = [serialize_appointment(a) for a in sorted(appts, key=lambda x: (x.date, x.time), reverse=True)]
    return data


@router.get("/{doctor_id}/available-slots")
def get_available_slots(doctor_id: str, date: str = Query(...), db: Session = Depends(get_db)):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    booked_times = {
        a.time for a in db.query(Appointment).filter(
            Appointment.doctor_id == doctor_id,
            Appointment.date == date,
            Appointment.status.in_(["Booked", "Confirmed", "Pending"]),
        ).all()
    }
    return {
        "doctorId": doctor_id,
        "date": date,
        "available": doc.available,
        "openSlots": [s for s in STANDARD_TIME_SLOTS if s not in booked_times],
        "bookedSlots": sorted(booked_times),
    }


@router.post("", response_model=DoctorOut, status_code=status.HTTP_201_CREATED)
def create_doctor(
    payload: DoctorCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    doc_id = f"DOC-{int(time.time() * 1000)}"
    email = payload.email or f"{payload.name.lower().replace('dr. ', '').replace(' ', '.')}@mediflowai.org"
    doc = Doctor(
        id=doc_id,
        name=payload.name.strip(),
        department=payload.department,
        specialization=payload.specialization,
        room=payload.room,
        phone=payload.phone,
        email=email,
        working_days=payload.workingDays,
        shift_start=payload.shiftStart,
        shift_end=payload.shiftEnd,
        available=payload.available,
        experience_years=payload.experienceYears,
        photo=payload.photo,
        daily_capacity=payload.dailyCapacity,
    )
    db.add(doc)
    db.add(
        Notification(
            id=f"notif-{int(time.time() * 1000)}",
            title="Doctor Added to Directory",
            detail=f"{doc.name} ({doc.department}) added to active roster.",
            time="Just now",
            unread=True,
            type="success",
        )
    )
    db.commit()
    db.refresh(doc)
    return serialize_doctor(doc)


@router.put("/{doctor_id}", response_model=DoctorOut)
def update_doctor(
    doctor_id: str,
    payload: DoctorUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "doctor")),
):
    if current_user.role == "doctor" and current_user.doctor_id != doctor_id:
        raise HTTPException(status_code=403, detail="Doctors can only edit their own profile.")
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    mapping = {
        "name": "name",
        "department": "department",
        "specialization": "specialization",
        "room": "room",
        "phone": "phone",
        "email": "email",
        "workingDays": "working_days",
        "shiftStart": "shift_start",
        "shiftEnd": "shift_end",
        "available": "available",
        "experienceYears": "experience_years",
        "photo": "photo",
        "dailyCapacity": "daily_capacity",
    }
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(doc, mapping[k], v)
    db.commit()
    db.refresh(doc)
    return serialize_doctor(doc)


@router.patch("/{doctor_id}/toggle-availability", response_model=DoctorOut)
def toggle_availability(
    doctor_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "staff", "doctor")),
):
    if current_user.role == "doctor" and current_user.doctor_id != doctor_id:
        raise HTTPException(status_code=403, detail="Doctors can only toggle their own availability.")
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    doc.available = not doc.available
    db.commit()
    db.refresh(doc)
    return serialize_doctor(doc)


@router.delete("/{doctor_id}")
def delete_doctor(
    doctor_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    count = db.query(Appointment).filter(Appointment.doctor_id == doctor_id).count()
    if count > 0:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete doctor with existing appointments.",
        )
    db.delete(doc)
    db.commit()
    return {"message": f"Doctor {doctor_id} deleted."}

