from datetime import date, datetime
from collections import Counter


ACTIVE_STATUSES = {
    "Booked",
    "Confirmed",
    "Pending"
}

STANDARD_TIME_SLOTS = [
    "09:00", "09:30",
    "10:00", "10:30",
    "11:00", "11:30",
    "12:00",
    "14:00", "14:30",
    "15:00", "15:30",
    "16:00", "16:30",
    "17:00"
]


class DataService:

    def __init__(self, clinic_data):

        self.doctors = clinic_data.get("doctors", [])
        self.appointments = clinic_data.get(
            "appointments", []
        )

        self.today = clinic_data.get(
            "today", date.today().isoformat()
        )

        self.time_slots = clinic_data.get(
            "standardTimeSlots",
            STANDARD_TIME_SLOTS
        )

    # =====================================
    # 1. DOCTOR RETRIEVAL
    # =====================================

    def get_doctors(
        self,
        department=None,
        available_only=False,
        doctorId=None
    ):

        doctors = self.doctors

        if department:
            doctors = [
                doctor for doctor in doctors
                if department.casefold() in
                doctor.get("department", "").casefold()
            ]

        if doctorId:
            doctors = [
                doctor for doctor in doctors
                if str(doctor.get("id")) == str(doctorId)
            ]

        if available_only:
            doctors = [
                doctor for doctor in doctors
                if doctor.get("available", False)
            ]

        return [
            {
                "id": doctor.get("id"),
                "name": doctor.get("name"),
                "department": doctor.get("department"),
                "available": doctor.get("available"),
                "workingDays": doctor.get("workingDays", []),
                "shiftStart": doctor.get("shiftStart"),
                "shiftEnd": doctor.get("shiftEnd"),
                "dailyCapacity": doctor.get("dailyCapacity"),
                "room": doctor.get("room")
            }
            for doctor in doctors
        ]

    # =====================================
    # 2. SLOT CONFLICT DETECTION
    # =====================================

    def has_slot_conflict(
        self,
        doctorId,
        appointment_date,
        appointment_time
    ):

        return any(
            str(appointment.get("doctorId")) == str(doctorId)
            and appointment.get("date") == appointment_date
            and str(appointment.get("time", ""))[:5]
            == appointment_time[:5]
            and appointment.get("status") in ACTIVE_STATUSES

            for appointment in self.appointments
        )

    # =====================================
    # 3. AVAILABLE APPOINTMENT SLOTS
    # =====================================

    def get_available_slots(
        self,
        appointment_date,
        department=None,
        doctorId=None,
        start_time=None,
        end_time=None
    ):

        selected_date = date.fromisoformat(
            appointment_date
        )

        if selected_date < date.fromisoformat(self.today):
            return []

        day = selected_date.strftime("%a").lower()

        doctors = self.get_doctors(
            department=department,
            available_only=True,
            doctorId=doctorId
        )

        available_slots = []

        for doctor in doctors:

            working_days = [
                str(value)[:3].lower()
                for value in doctor.get("workingDays", [])
            ]

            if day not in working_days:
                continue

            shift_start = doctor.get("shiftStart")
            shift_end = doctor.get("shiftEnd")

            if not shift_start or not shift_end:
                continue

            active_count = sum(
                1 for appointment in self.appointments
                if str(appointment.get("doctorId"))
                == str(doctor["id"])
                and appointment.get("date")
                == appointment_date
                and appointment.get("status")
                in ACTIVE_STATUSES
            )

            capacity = doctor.get("dailyCapacity")

            if (
                isinstance(capacity, (int, float))
                and active_count >= capacity
            ):
                continue

            for slot in self.time_slots:

                if not shift_start[:5] <= slot < shift_end[:5]:
                    continue

                if start_time and slot < start_time:
                    continue

                if end_time and slot >= end_time:
                    continue

                if self.has_slot_conflict(
                    doctor["id"],
                    appointment_date,
                    slot
                ):
                    continue

                available_slots.append({
                    "doctorId": doctor["id"],
                    "doctorName": doctor["name"],
                    "department": doctor["department"],
                    "date": appointment_date,
                    "time": slot
                })

        return available_slots

    # =====================================
    # 4. FILTER APPOINTMENT RECORDS
    # =====================================

    def get_appointments(
        self,
        fromDate=None,
        toDate=None,
        doctorId=None,
        department=None,
        status=None
    ):

        records = self.appointments

        if fromDate:
            date.fromisoformat(fromDate)

            records = [
                appointment for appointment in records
                if appointment.get("date", "") >= fromDate
            ]

        if toDate:
            date.fromisoformat(toDate)

            records = [
                appointment for appointment in records
                if appointment.get("date", "") <= toDate
            ]

        if fromDate and toDate and fromDate > toDate:
            raise ValueError("Invalid appointment date range.")

        if doctorId:
            records = [
                appointment for appointment in records
                if str(appointment.get("doctorId"))
                == str(doctorId)
            ]

        if department:
            records = [
                appointment for appointment in records
                if department.casefold() in
                appointment.get("department", "").casefold()
            ]

        if status:
            records = [
                appointment for appointment in records
                if appointment.get("status", "").casefold()
                == status.casefold()
            ]

        return records

    # =====================================
    # 5. APPOINTMENT STATISTICS
    # =====================================

    def get_appointment_statistics(
        self,
        fromDate=None,
        toDate=None,
        doctorId=None,
        department=None
    ):

        records = self.get_appointments(
            fromDate=fromDate,
            toDate=toDate,
            doctorId=doctorId,
            department=department
        )

        status_counts = Counter(
            appointment.get("status", "Unknown")
            for appointment in records
        )

        total = len(records)

        completed = status_counts.get("Completed", 0)
        cancelled = status_counts.get("Cancelled", 0)
        missed = status_counts.get("Missed", 0)
        booked = status_counts.get("Booked", 0)
        confirmed = status_counts.get("Confirmed", 0)
        pending = status_counts.get("Pending", 0)

        attendance_total = completed + missed

        return {
            "total": total,
            "completed": completed,
            "cancelled": cancelled,
            "missed": missed,
            "booked": booked,
            "confirmed": confirmed,
            "pending": pending,

            "completionRate": round(
                completed / total * 100, 2
            ) if total else None,

            "cancellationRate": round(
                cancelled / total * 100, 2
            ) if total else None,

            "noShowRate": round(
                missed / attendance_total * 100, 2
            ) if attendance_total else None,

            "statusBreakdown": dict(status_counts)
        }

    # =====================================
    # 6. GROUPED REPORT STATISTICS
    # =====================================

    def get_report_data(
        self,
        reportType,
        fromDate=None,
        toDate=None,
        filterEntity="All"
    ):

        doctorId = None
        department = None

        if reportType == "daily":
            fromDate = fromDate or self.today
            toDate = fromDate

        elif reportType == "weekly":
            if not fromDate or not toDate:
                raise ValueError(
                    "Weekly reports require a date range."
                )

        elif reportType == "doctor":

            if filterEntity not in ("All", None, ""):

                matches = [
                    doctor for doctor in self.doctors
                    if str(doctor.get("id")) == str(filterEntity)
                    or doctor.get("name") == filterEntity
                ]

                if len(matches) != 1:
                    raise ValueError(
                        "Doctor selection is invalid or ambiguous."
                    )

                doctorId = matches[0]["id"]

        elif reportType == "department":

            if filterEntity not in ("All", None, ""):
                department = filterEntity

        else:
            raise ValueError("Invalid report type.")

        records = self.get_appointments(
            fromDate=fromDate,
            toDate=toDate,
            doctorId=doctorId,
            department=department
        )

        summary = self.get_appointment_statistics(
            fromDate=fromDate,
            toDate=toDate,
            doctorId=doctorId,
            department=department
        )

        daily_counts = Counter(
            appointment.get("date")
            for appointment in records
        )

        department_counts = Counter(
            appointment.get("department", "Unknown")
            for appointment in records
        )

        doctor_names = {
            str(doctor.get("id")): doctor.get("name")
            for doctor in self.doctors
        }

        doctor_counts = Counter(
            doctor_names.get(
                str(appointment.get("doctorId")),
                "Unknown Doctor"
            )
            for appointment in records
        )

        hourly_counts = Counter(
            str(appointment.get("time", ""))[:2]
            for appointment in records
            if appointment.get("time")
        )

        return {
            "reportType": reportType,
            "fromDate": fromDate,
            "toDate": toDate,
            "filterEntity": filterEntity,
            "summary": summary,
            "dailyBreakdown": dict(
                sorted(daily_counts.items())
            ),
            "departmentBreakdown": dict(
                department_counts
            ),
            "doctorBreakdown": dict(
                doctor_counts
            ),
            "hourlyBreakdown": dict(
                sorted(hourly_counts.items())
            )
        }