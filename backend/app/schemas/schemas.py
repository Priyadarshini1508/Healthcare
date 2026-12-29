"""Pydantic v2 schemas matching the React frontend's camelCase payloads."""
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class CamelModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


# ---------- Auth & Users ----------
class UserRegister(CamelModel):
    email: EmailStr
    fullName: str = Field(..., min_length=2, max_length=150)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="staff", pattern="^(admin|staff|doctor)$")


class UserLogin(CamelModel):
    email: EmailStr
    password: str


class UserOut(CamelModel):
    id: int
    email: EmailStr
    fullName: str
    role: str
    doctorId: Optional[str] = None
    isActive: bool


class TokenResponse(CamelModel):
    accessToken: str
    tokenType: str = "bearer"
    user: UserOut


# ---------- Patients ----------
class PatientBase(CamelModel):
    fullName: str = Field(..., min_length=2, max_length=150)
    dob: str
    age: int = Field(..., ge=0, le=125)
    gender: str
    phone: str
    email: EmailStr
    address: str = "On File"
    emergencyContactName: str = "Emergency Contact"
    emergencyContactPhone: str = ""
    preferredDepartment: str
    adminNotes: str = ""
    avatar: str = ""


class PatientCreate(PatientBase):
    pass


class PatientUpdate(CamelModel):
    fullName: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    address: Optional[str] = None
    emergencyContactName: Optional[str] = None
    emergencyContactPhone: Optional[str] = None
    preferredDepartment: Optional[str] = None
    adminNotes: Optional[str] = None
    avatar: Optional[str] = None


class PatientNotesUpdate(CamelModel):
    adminNotes: str


class PatientOut(PatientBase):
    id: str
    code: str
    emergencyContact: str
    registeredAt: str


# ---------- Doctors ----------
class DoctorBase(CamelModel):
    name: str = Field(..., min_length=2, max_length=150)
    department: str
    specialization: str
    room: str
    phone: str = "+1 (555) 810-1000"
    email: str = ""
    workingDays: list[str] = Field(default_factory=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri"])
    shiftStart: str = "09:00"
    shiftEnd: str = "17:00"
    available: bool = True
    experienceYears: int = Field(default=5, ge=0, le=70)
    photo: str = ""
    dailyCapacity: int = Field(default=12, ge=1, le=60)


class DoctorCreate(DoctorBase):
    pass


class DoctorUpdate(CamelModel):
    name: Optional[str] = None
    department: Optional[str] = None
    specialization: Optional[str] = None
    room: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    workingDays: Optional[list[str]] = None
    shiftStart: Optional[str] = None
    shiftEnd: Optional[str] = None
    available: Optional[bool] = None
    experienceYears: Optional[int] = None
    photo: Optional[str] = None
    dailyCapacity: Optional[int] = None


class DoctorOut(DoctorBase):
    id: str


# ---------- Appointments ----------
VALID_STATUSES = ("Booked", "Confirmed", "Completed", "Pending", "Cancelled", "Missed")


class AppointmentCreate(CamelModel):
    patientId: str
    doctorId: str
    department: Optional[str] = None
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    visitReason: str = "Routine Scheduled Follow-Up"
    reminderPreference: str = "SMS + Email"
    notes: str = ""


class AppointmentUpdate(CamelModel):
    status: Optional[str] = None
    visitReason: Optional[str] = None
    reminderPreference: Optional[str] = None
    reminderSent: Optional[bool] = None
    notes: Optional[str] = None


class AppointmentReschedule(CamelModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    doctorId: Optional[str] = None


class AppointmentCancel(CamelModel):
    reason: str = "Cancelled at administrative desk."


class AppointmentOut(CamelModel):
    id: str
    patientId: str
    doctorId: str
    department: str
    date: str
    time: str
    status: str
    visitReason: str
    leadTimeDays: int
    reminderSent: bool
    reminderSentAt: Optional[str] = None
    reminderPreference: str
    notes: str


# ---------- Email ----------
class EmailTestRequest(CamelModel):
    toEmail: EmailStr


class EmailLogOut(CamelModel):
    id: str
    appointmentId: Optional[str] = None
    recipientEmail: str
    recipientName: str
    subject: str
    emailType: str
    status: str
    detail: str
    sentAt: str


# ---------- ML ----------
class NoShowPredictionRequest(CamelModel):
    leadTimeDays: int = Field(..., ge=0, le=365)
    priorAttendanceRate: float = Field(..., ge=0, le=100)
    hourOfDay: int = Field(..., ge=0, le=23)
    dayOfWeek: int = Field(default=1, ge=0, le=6)  # 0=Mon .. 6=Sun
    reminderSent: bool = True
    department: str = "General Medicine"
    modelName: Optional[str] = None  # optional override


class DemandPredictionRequest(CamelModel):
    dayOfWeek: int = Field(..., ge=0, le=6)
    isWeekend: int = Field(default=0, ge=0, le=1)
    department: str = "General Medicine"
    prevDayVolume: float = Field(..., ge=0)
    rolling7dAvg: float = Field(..., ge=0)
    month: int = Field(default=12, ge=1, le=12)


# ---------- AI Assistant ----------
class AIChatRequest(CamelModel):
    message: str = Field(..., min_length=1, max_length=2000)
    promptMode: str = Field(
        default="context-based",
        pattern="^(zero-shot|few-shot|role-based|context-based)$",
    )


class AIReportRequest(CamelModel):
    reportType: str = Field(default="daily", pattern="^(daily|weekly|doctor|department)$")
    fromDate: Optional[str] = None
    toDate: Optional[str] = None
    entityId: Optional[str] = None


# ---------- Data / ETL ----------
class CsvTextRequest(CamelModel):
    csvText: str
    fileName: str = "uploaded_schedule.csv"


class CsvLogOut(CamelModel):
    id: str
    fileName: str
    timestamp: str
    totalRows: int
    validatedRows: int
    duplicatesRemoved: int
    invalidRows: int
    normalizedFields: int
    status: str
    storageLocation: str


class NotificationOut(CamelModel):
    id: str
    title: str
    detail: str
    time: str
    unread: bool
    type: str


class GenericMessage(CamelModel):
    message: str
    data: Optional[Any] = None

