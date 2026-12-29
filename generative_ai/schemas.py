from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator


# ==========================================
# COMMON DATA SCHEMAS
# ==========================================

class DoctorData(BaseModel):

    id: str | int
    name: str
    department: str
    available: bool = False

    workingDays: list[str] = Field(
        default_factory=list
    )

    shiftStart: str | None = None
    shiftEnd: str | None = None
    dailyCapacity: int | None = Field(
        default=None, ge=0
    )
    room: str | None = None


class AppointmentData(BaseModel):

    id: str | int
    doctorId: str | int
    department: str
    date: date
    time: str

    status: Literal[
        "Booked",
        "Confirmed",
        "Pending",
        "Completed",
        "Cancelled",
        "Missed"
    ]


class ClinicData(BaseModel):

    doctors: list[DoctorData] = Field(
        default_factory=list
    )

    appointments: list[AppointmentData] = Field(
        default_factory=list
    )

    today: date = Field(
        default_factory=date.today
    )

    standardTimeSlots: list[str] = Field(
        default_factory=lambda: [
            "09:00", "09:30",
            "10:00", "10:30",
            "11:00", "11:30",
            "12:00",
            "14:00", "14:30",
            "15:00", "15:30",
            "16:00", "16:30",
            "17:00"
        ]
    )


# ==========================================
# FEATURE 1: APPOINTMENT ASSISTANT
# ==========================================

class ChatRequest(BaseModel):

    message: str = Field(
        min_length=1,
        max_length=2000
    )

    clinicData: ClinicData = Field(
        default_factory=ClinicData
    )


class AvailableSlot(BaseModel):

    doctorId: str | int
    doctorName: str
    department: str
    date: date
    time: str


class PolicySource(BaseModel):

    id: str
    title: str


class ChatResponse(BaseModel):

    title: str
    text: str

    sourceType: Literal[
        "Clinic Data",
        "Clinic Policy",
        "General Guidance",
        "Unavailable"
    ]

    slots: list[AvailableSlot] = Field(
        default_factory=list
    )

    sources: list[PolicySource] = Field(
        default_factory=list
    )

    action: Literal[
        "book_appointment",
        "view_appointments",
        "view_doctors"
    ] | None = None

    actionLabel: str | None = None


# ==========================================
# FEATURE 2: ADMINISTRATIVE FAQ ASSISTANT
# ==========================================

class FAQRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=2000
    )


class FAQResponse(BaseModel):

    answer: str

    sources: list[PolicySource] = Field(
        default_factory=list
    )

    grounded: bool = False


# ==========================================
# FEATURE 3: AI REPORT GENERATOR
# ==========================================

class ReportRequest(BaseModel):

    reportType: Literal[
        "daily",
        "weekly",
        "doctor",
        "department"
    ]

    fromDate: date | None = None
    toDate: date | None = None

    filterEntity: str | int | None = "All"

    clinicData: ClinicData = Field(
        default_factory=ClinicData
    )

    @model_validator(mode="after")
    def validate_date_range(self):

        if self.fromDate and self.toDate:

            if self.fromDate > self.toDate:
                raise ValueError(
                    "fromDate cannot be after toDate."
                )

        if self.reportType == "weekly":

            if not self.fromDate or not self.toDate:
                raise ValueError(
                    "Weekly reports require both dates."
                )

        return self


class ReportSummary(BaseModel):

    total: int
    completed: int
    cancelled: int
    missed: int
    booked: int
    confirmed: int
    pending: int

    completionRate: float | None = None
    cancellationRate: float | None = None
    noShowRate: float | None = None

    statusBreakdown: dict[str, int] = Field(
        default_factory=dict
    )


class ReportResponse(BaseModel):

    title: str

    reportType: Literal[
        "daily",
        "weekly",
        "doctor",
        "department"
    ]

    fromDate: date | None = None
    toDate: date | None = None

    filterEntity: str | int | None = "All"

    summary: ReportSummary

    executiveSummary: str

    keyObservations: list[str] = Field(
        default_factory=list
    )

    attendanceAnalysis: str

    recommendations: list[str] = Field(
        default_factory=list
    )

    limitations: list[str] = Field(
        default_factory=list
    )

    dailyBreakdown: dict[str, int] = Field(
        default_factory=dict
    )

    departmentBreakdown: dict[str, int] = Field(
        default_factory=dict
    )

    doctorBreakdown: dict[str, int] = Field(
        default_factory=dict
    )

    hourlyBreakdown: dict[str, int] = Field(
        default_factory=dict
    )