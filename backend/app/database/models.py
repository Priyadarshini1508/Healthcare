"""SQLAlchemy ORM models for MediFlow AI operational database."""
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database.db import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), nullable=False, default="staff")  # admin | staff | doctor
    doctor_id = Column(String(64), ForeignKey("doctors.id"), nullable=True)  # linked provider for doctor role
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Patient(Base):
    __tablename__ = "patients"

    id = Column(String(64), primary_key=True, index=True)
    code = Column(String(32), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False, index=True)
    dob = Column(String(20), nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String(30), nullable=False)
    phone = Column(String(50), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    address = Column(String(255), default="On File")
    emergency_contact_name = Column(String(150), default="Emergency Contact")
    emergency_contact_phone = Column(String(50), default="")
    emergency_contact = Column(String(220), default="On File")
    preferred_department = Column(String(100), nullable=False, index=True)
    admin_notes = Column(Text, default="")
    avatar = Column(String(500), default="")
    registered_at = Column(String(20), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    appointments = relationship("Appointment", back_populates="patient")


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(150), nullable=False, index=True)
    department = Column(String(100), nullable=False, index=True)
    specialization = Column(String(150), nullable=False)
    room = Column(String(50), nullable=False)
    phone = Column(String(50), default="+91 80 4120 1000")
    email = Column(String(255), default="")
    working_days = Column(JSON, nullable=False, default=list)
    shift_start = Column(String(10), nullable=False, default="09:00")
    shift_end = Column(String(10), nullable=False, default="17:00")
    available = Column(Boolean, nullable=False, default=True)
    experience_years = Column(Integer, nullable=False, default=5)
    photo = Column(String(500), default="")
    daily_capacity = Column(Integer, nullable=False, default=12)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    appointments = relationship("Appointment", back_populates="doctor")


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(String(64), primary_key=True, index=True)
    patient_id = Column(String(64), ForeignKey("patients.id"), nullable=False, index=True)
    doctor_id = Column(String(64), ForeignKey("doctors.id"), nullable=False, index=True)
    department = Column(String(100), nullable=False, index=True)
    date = Column(String(20), nullable=False, index=True)  # YYYY-MM-DD
    time = Column(String(10), nullable=False)  # HH:MM (24h)
    status = Column(String(30), nullable=False, default="Booked", index=True)
    visit_reason = Column(String(200), default="Routine Scheduled Follow-Up")
    lead_time_days = Column(Integer, nullable=False, default=0)
    reminder_sent = Column(Boolean, nullable=False, default=False)
    reminder_sent_at = Column(String(40), nullable=True)
    reminder_preference = Column(String(50), default="Email + SMS")
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="appointments")
    doctor = relationship("Doctor", back_populates="appointments")


class EmailLog(Base):
    __tablename__ = "email_logs"

    id = Column(String(64), primary_key=True, index=True)
    appointment_id = Column(String(64), nullable=True, index=True)
    recipient_email = Column(String(255), nullable=False)
    recipient_name = Column(String(150), default="")
    subject = Column(String(255), nullable=False)
    email_type = Column(String(40), nullable=False, default="reminder")  # booking | reminder | test
    status = Column(String(40), nullable=False)  # sent | queued_smtp_not_configured | failed
    detail = Column(Text, default="")
    sent_at = Column(String(40), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class CsvImportLog(Base):
    __tablename__ = "csv_import_logs"

    id = Column(String(64), primary_key=True, index=True)
    file_name = Column(String(255), nullable=False)
    timestamp = Column(String(40), nullable=False)
    total_rows = Column(Integer, nullable=False, default=0)
    validated_rows = Column(Integer, nullable=False, default=0)
    duplicates_removed = Column(Integer, nullable=False, default=0)
    invalid_rows = Column(Integer, nullable=False, default=0)
    normalized_fields = Column(Integer, nullable=False, default=0)
    status = Column(String(60), nullable=False, default="Aggregated & Synced")
    storage_location = Column(String(500), default="local")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    detail = Column(Text, nullable=False)
    time = Column(String(40), default="Just now")
    unread = Column(Boolean, default=True, nullable=False)
    type = Column(String(30), default="info")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
