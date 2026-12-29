"""Real-time Indian clinic seed data relative to the current local date."""
from datetime import date, timedelta

import bcrypt
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import (
    Appointment,
    CsvImportLog,
    Doctor,
    Notification,
    Patient,
    User,
)

DEPARTMENTS = [
    "General Medicine",
    "Outpatient Cardiology",
    "Orthopedics",
    "Pediatrics",
    "Dermatology",
    "ENT & Audiology",
    "Ophthalmology",
]

STANDARD_TIME_SLOTS = [
    "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00",
    "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00",
]

CLINIC_POLICY_FAQS = [
    {
        "id": "faq-timings",
        "title": "Clinic Operating Hours & Shift Windows",
        "category": "Timings",
        "answer": (
            "MediFlow AI Multispecialty Clinic, Indiranagar (Bengaluru) operates Monday through "
            "Friday from 09:00 to 17:30 IST, and Saturday from 09:00 to 14:00 IST (select Pediatrics "
            "& Ophthalmology desks). Front-desk check-in opens at 08:30 IST. Midday buffer: 12:30–14:00 IST."
        ),
    },
    {
        "id": "faq-booking",
        "title": "Standard Appointment Booking Workflow",
        "category": "Booking",
        "answer": (
            "Appointments are booked in 30-minute slots via the guided Book Appointment wizard: "
            "(1) Select or register a patient, (2) Choose Department & Available Doctor, "
            "(3) Pick Date & Open Slot with live conflict check, (4) Enter visit reason & reminder "
            "preference (Email + SMS), and (5) Review & Confirm."
        ),
    },
    {
        "id": "faq-cancellation",
        "title": "Cancellation & Rescheduling Policy",
        "category": "Policy",
        "answer": (
            "Patients may reschedule or cancel appointments at no fee up to 12 hours prior to the "
            "scheduled slot. Same-day cancellations reopen for walk-in patients. Arrivals more than "
            "20 minutes late without notice are marked as Missed."
        ),
    },
    {
        "id": "faq-departments",
        "title": "Available Outpatient Departments",
        "category": "Departments",
        "answer": (
            "Active desks at our Indiranagar, Bengaluru campus: General Medicine (OPD Rooms 102–104), "
            "Outpatient Cardiology (Room 204), Pediatrics (Room 108), Orthopedics (Room 301), "
            "Dermatology (Room 210), ENT & Audiology (Room 215), and Ophthalmology (Room 305)."
        ),
    },
    {
        "id": "faq-noshow",
        "title": "Automated Email & Attendance Reminder SOP",
        "category": "Operations",
        "answer": (
            f"MediFlow AI runs a live background email scheduler every minute. Upcoming appointments "
            f"receive an automated Email reminder {settings.reminder_lead_hours} hours before the "
            "slot (for example, a 2:00 PM appointment is reminded at 12:00 PM). Staff can also trigger "
            "a manual reminder immediately from the No-Show Prediction queue."
        ),
    },
]


def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _d(offset_days: int) -> str:
    """Return real-time date relative to actual today (IST/local)."""
    base = date.fromisoformat(settings.today)
    return (base + timedelta(days=offset_days)).isoformat()


def seed_database(db: Session) -> None:
    """Populate Indian doctors, patients, real-time dated appointments, and RBAC users."""
    if db.query(Doctor).count() == 0:
        doctors = [
            Doctor(
                id="DOC-101", name="Dr. Ananya Sharma", department="General Medicine",
                specialization="Primary Care & Internal Medicine Desk", room="OPD 102",
                phone="+91 80 4120 1102", email="ananya.sharma@mediflowai.in",
                working_days=["Mon", "Tue", "Wed", "Thu", "Fri"], shift_start="09:00", shift_end="17:00",
                available=True, experience_years=12, daily_capacity=14, photo="",
            ),
            Doctor(
                id="DOC-102", name="Dr. Rajesh Nair", department="Outpatient Cardiology",
                specialization="Preventive Cardiology & Heart Desk", room="OPD 204",
                phone="+91 80 4120 1204", email="rajesh.nair@mediflowai.in",
                working_days=["Mon", "Tue", "Thu", "Fri"], shift_start="09:00", shift_end="16:30",
                available=True, experience_years=15, daily_capacity=12, photo="",
            ),
            Doctor(
                id="DOC-103", name="Dr. Kavya Iyer", department="Pediatrics",
                specialization="Child Wellness & Pediatric Scheduling", room="OPD 108",
                phone="+91 80 4120 1108", email="kavya.iyer@mediflowai.in",
                working_days=["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], shift_start="09:00", shift_end="17:00",
                available=True, experience_years=9, daily_capacity=14, photo="",
            ),
            Doctor(
                id="DOC-104", name="Dr. Vikram Deshmukh", department="Orthopedics",
                specialization="Bone, Joint & Sports Injury Desk", room="OPD 301",
                phone="+91 80 4120 1301", email="vikram.deshmukh@mediflowai.in",
                working_days=["Mon", "Wed", "Thu", "Fri"], shift_start="09:30", shift_end="17:00",
                available=True, experience_years=11, daily_capacity=12, photo="",
            ),
            Doctor(
                id="DOC-105", name="Dr. Meera Kulkarni", department="Dermatology",
                specialization="Clinical Skin & Allergy Outpatient", room="OPD 210",
                phone="+91 80 4120 1210", email="meera.kulkarni@mediflowai.in",
                working_days=["Tue", "Wed", "Thu", "Fri"], shift_start="09:00", shift_end="16:00",
                available=True, experience_years=8, daily_capacity=11, photo="",
            ),
            Doctor(
                id="DOC-106", name="Dr. Arjun Reddy", department="ENT & Audiology",
                specialization="ENT & Sinus Outpatient Operations", room="OPD 215",
                phone="+91 80 4120 1215", email="arjun.reddy@mediflowai.in",
                working_days=["Mon", "Tue", "Wed", "Fri"], shift_start="10:00", shift_end="17:00",
                available=True, experience_years=14, daily_capacity=12, photo="",
            ),
            Doctor(
                id="DOC-107", name="Dr. Sneha Menon", department="Ophthalmology",
                specialization="Vision & Retina Outpatient Desk", room="OPD 305",
                phone="+91 80 4120 1305", email="sneha.menon@mediflowai.in",
                working_days=["Mon", "Tue", "Thu", "Sat"], shift_start="09:00", shift_end="16:30",
                available=False, experience_years=10, daily_capacity=12, photo="",
            ),
            Doctor(
                id="DOC-108", name="Dr. Rohan Chatterjee", department="General Medicine",
                specialization="Walk-In & Same-Day Consultations", room="OPD 104",
                phone="+91 80 4120 1104", email="rohan.chatterjee@mediflowai.in",
                working_days=["Mon", "Tue", "Wed", "Thu", "Fri"], shift_start="09:00", shift_end="17:00",
                available=True, experience_years=7, daily_capacity=14, photo="",
            ),
        ]
        db.add_all(doctors)
        db.flush()

    if db.query(User).count() == 0:
        db.add_all([
            User(
                email="admin@mediflowai.in",
                full_name="Arjun Malhotra",
                hashed_password=_hash("Admin@123"),
                role="admin",
                doctor_id=None,
            ),
            User(
                email="staff@mediflowai.in",
                full_name="Pooja Deshpande",
                hashed_password=_hash("Staff@123"),
                role="staff",
                doctor_id=None,
            ),
            User(
                email="ananya.sharma@mediflowai.in",
                full_name="Dr. Ananya Sharma",
                hashed_password=_hash("Doctor@123"),
                role="doctor",
                doctor_id="DOC-101",
            ),
        ])

    if db.query(Patient).count() == 0:
        patients = [
            Patient(
                id="PAT-2001", code="PT-2001", full_name="Aarav Mehta", dob="1988-04-14", age=38,
                gender="Male", phone="+91 98450 11234", email="aarav.mehta@example.in",
                address="14, 12th Main Road, Indiranagar, Bengaluru, Karnataka 560038",
                emergency_contact_name="Ritu Mehta", emergency_contact_phone="+91 98450 11235",
                emergency_contact="Ritu Mehta • +91 98450 11235",
                preferred_department="General Medicine",
                admin_notes="Prefers morning slots before 11:00 AM. Email reminder verified.",
                avatar="", registered_at=_d(-120),
            ),
            Patient(
                id="PAT-2002", code="PT-2002", full_name="Priya Subramanian", dob="1975-11-03", age=51,
                gender="Female", phone="+91 98401 44567", email="priya.subramanian@example.in",
                address="28, Besant Nagar 3rd Avenue, Chennai, Tamil Nadu 600090",
                emergency_contact_name="Suresh Subramanian", emergency_contact_phone="+91 98401 44568",
                emergency_contact="Suresh Subramanian • +91 98401 44568",
                preferred_department="Outpatient Cardiology",
                admin_notes="Prefers ground-floor OPD access and Email + SMS reminders.",
                avatar="", registered_at=_d(-95),
            ),
            Patient(
                id="PAT-2003", code="PT-2003", full_name="Karthik Rao", dob="1993-07-22", age=33,
                gender="Male", phone="+91 99002 33412", email="karthik.rao@example.in",
                address="Flat 402, Jubilee Hills Road No. 36, Hyderabad, Telangana 500033",
                emergency_contact_name="Lakshmi Rao", emergency_contact_phone="+91 99002 33413",
                emergency_contact="Lakshmi Rao • +91 99002 33413",
                preferred_department="Dermatology",
                admin_notes="Usually books afternoon slots after 14:00 IST.",
                avatar="", registered_at=_d(-80),
            ),
            Patient(
                id="PAT-2004", code="PT-2004", full_name="Neha Joshi", dob="1968-01-29", age=58,
                gender="Female", phone="+91 98220 77890", email="neha.joshi@example.in",
                address="7B, Prabhat Road, Deccan Gymkhana, Pune, Maharashtra 411004",
                emergency_contact_name="Sameer Joshi", emergency_contact_phone="+91 98220 77891",
                emergency_contact="Sameer Joshi • +91 98220 77891",
                preferred_department="Orthopedics",
                admin_notes="Requests phone/email confirmation 24 hours prior to visit.",
                avatar="", registered_at=_d(-160),
            ),
            Patient(
                id="PAT-2005", code="PT-2005", full_name="Anika Patel", dob="2016-09-09", age=10,
                gender="Female", phone="+91 98250 99012", email="patel.family@example.in",
                address="112, Koramangala 4th Block, Bengaluru, Karnataka 560034",
                emergency_contact_name="Kiran Patel (Parent)", emergency_contact_phone="+91 98250 99012",
                emergency_contact="Kiran Patel (Parent) • +91 98250 99012",
                preferred_department="Pediatrics",
                admin_notes="Guardian prefers post-school slots (15:00–17:00 IST).",
                avatar="", registered_at=_d(-65),
            ),
            Patient(
                id="PAT-2006", code="PT-2006", full_name="Siddharth Gupta", dob="1982-12-17", age=44,
                gender="Male", phone="+91 98111 22456", email="siddharth.gupta@example.in",
                address="A-45, Greater Kailash II, New Delhi 110048",
                emergency_contact_name="Nidhi Gupta", emergency_contact_phone="+91 98111 22457",
                emergency_contact="Nidhi Gupta • +91 98111 22457",
                preferred_department="ENT & Audiology",
                admin_notes="Frequent traveller; prefers Tuesday or Friday morning slots.",
                avatar="", registered_at=_d(-50),
            ),
            Patient(
                id="PAT-2007", code="PT-2007", full_name="Divya Krishnan", dob="1990-06-05", age=36,
                gender="Female", phone="+91 94470 55678", email="divya.krishnan@example.in",
                address="19, Panampilly Nagar, Kochi, Kerala 682036",
                emergency_contact_name="Arvind Krishnan", emergency_contact_phone="+91 94470 55679",
                emergency_contact="Arvind Krishnan • +91 94470 55679",
                preferred_department="General Medicine",
                admin_notes="Arrives 15 minutes early. Digital check-in opted in.",
                avatar="", registered_at=_d(-40),
            ),
            Patient(
                id="PAT-2008", code="PT-2008", full_name="Manish Tiwari", dob="1979-03-11", age=47,
                gender="Male", phone="+91 98200 66781", email="manish.tiwari@example.in",
                address="504, Pali Hill, Bandra West, Mumbai, Maharashtra 400050",
                emergency_contact_name="Shweta Tiwari", emergency_contact_phone="+91 98200 66782",
                emergency_contact="Shweta Tiwari • +91 98200 66782",
                preferred_department="Ophthalmology",
                admin_notes="History of late-afternoon rescheduling; send email reminder 24h prior.",
                avatar="", registered_at=_d(-110),
            ),
            Patient(
                id="PAT-2009", code="PT-2009", full_name="Ishita Banerjee", dob="1997-08-25", age=29,
                gender="Female", phone="+91 98301 12089", email="ishita.banerjee@example.in",
                address="22, Salt Lake Sector V, Kolkata, West Bengal 700091",
                emergency_contact_name="Subir Banerjee", emergency_contact_phone="+91 98301 12090",
                emergency_contact="Subir Banerjee • +91 98301 12090",
                preferred_department="Dermatology",
                admin_notes="Prefers Email notifications for appointment updates.",
                avatar="", registered_at=_d(-30),
            ),
            Patient(
                id="PAT-2010", code="PT-2010", full_name="Ritesh Agarwal", dob="1969-10-02", age=57,
                gender="Male", phone="+91 98290 66740", email="ritesh.agarwal@example.in",
                address="88, C-Scheme, Ashok Nagar, Jaipur, Rajasthan 302001",
                emergency_contact_name="Sunita Agarwal", emergency_contact_phone="+91 98290 66741",
                emergency_contact="Sunita Agarwal • +91 98290 66741",
                preferred_department="Outpatient Cardiology",
                admin_notes="Prefers Dr. Rajesh Nair morning queue. Parking pass requested.",
                avatar="", registered_at=_d(-140),
            ),
        ]
        db.add_all(patients)
        db.flush()

    if db.query(Appointment).count() == 0:
        appts = [
            # Historical (real-time relative to today)
            ("APT-4001", "PAT-2001", "DOC-101", "General Medicine", _d(-14), "09:00", "Completed", "Annual Wellness Check-In", 5, True, "Email + SMS", "Checked in on time at Bengaluru OPD."),
            ("APT-4002", "PAT-2002", "DOC-102", "Outpatient Cardiology", _d(-12), "10:00", "Completed", "Routine Scheduled Follow-Up", 7, True, "Email + SMS", "Follow-up scheduling verified."),
            ("APT-4003", "PAT-2003", "DOC-105", "Dermatology", _d(-11), "15:30", "Cancelled", "Routine Scheduled Follow-Up", 14, True, "Email", "Cancelled 18h prior due to office travel."),
            ("APT-4004", "PAT-2004", "DOC-104", "Orthopedics", _d(-9), "11:00", "Completed", "Referral Coordination Visit", 4, True, "Email", "Wheelchair escort arranged at gate 1."),
            ("APT-4005", "PAT-2008", "DOC-107", "Ophthalmology", _d(-8), "16:00", "Missed", "Routine Scheduled Follow-Up", 19, False, "Email", "No arrival logged within 20-min window."),
            ("APT-4006", "PAT-2005", "DOC-103", "Pediatrics", _d(-7), "15:30", "Completed", "Annual Wellness Check-In", 3, True, "Email + SMS", "Parent checked in 10 mins early."),
            ("APT-4007", "PAT-2006", "DOC-106", "ENT & Audiology", _d(-6), "10:30", "Completed", "New Patient Intake & Consultation", 6, True, "Email + SMS", "Digital intake forms completed."),
            ("APT-4008", "PAT-2009", "DOC-105", "Dermatology", _d(-5), "16:30", "Missed", "Routine Scheduled Follow-Up", 21, False, "Email", "Long lead time without reminder confirmation."),
            ("APT-4009", "PAT-2007", "DOC-101", "General Medicine", _d(-4), "09:30", "Completed", "Administrative Documentation Review", 2, True, "Email", "Records processed smoothly."),
            ("APT-4010", "PAT-2010", "DOC-102", "Outpatient Cardiology", _d(-3), "09:00", "Completed", "Routine Scheduled Follow-Up", 8, True, "Email + SMS", "Parking voucher issued."),
            ("APT-4011", "PAT-2003", "DOC-108", "General Medicine", _d(-2), "14:00", "Completed", "Walk-In Urgent Scheduling Slot", 0, True, "SMS", "Same-day walk-in allocation."),
            ("APT-4012", "PAT-2008", "DOC-106", "ENT & Audiology", _d(-1), "16:00", "Cancelled", "Referral Coordination Visit", 12, True, "Email", "Rescheduled for later this week."),
            ("APT-4013", "PAT-2001", "DOC-101", "General Medicine", _d(-1), "09:30", "Completed", "Routine Scheduled Follow-Up", 4, True, "Email + SMS", "Completed on schedule."),
            ("APT-4014", "PAT-2004", "DOC-104", "Orthopedics", _d(-1), "11:30", "Completed", "Routine Scheduled Follow-Up", 5, True, "Email + SMS", "Next review booked."),
            ("APT-4015", "PAT-2009", "DOC-105", "Dermatology", _d(-1), "15:00", "Cancelled", "Routine Scheduled Follow-Up", 10, True, "Email", "Cancelled via front desk."),

            # TODAY (real-time date!)
            ("APT-4016", "PAT-2001", "DOC-101", "General Medicine", _d(0), "09:00", "Completed", "Annual Wellness Check-In", 3, True, "Email + SMS", "Checked out at 09:28 IST."),
            ("APT-4017", "PAT-2007", "DOC-101", "General Medicine", _d(0), "10:00", "Completed", "Routine Scheduled Follow-Up", 2, True, "Email", "Checked in digitally."),
            ("APT-4018", "PAT-2002", "DOC-102", "Outpatient Cardiology", _d(0), "10:30", "Confirmed", "Routine Scheduled Follow-Up", 6, True, "Email + SMS", "Confirmed via email."),
            ("APT-4019", "PAT-2004", "DOC-104", "Orthopedics", _d(0), "11:00", "Booked", "Referral Coordination Visit", 9, True, "Email", "OPD 301 notified."),
            ("APT-4020", "PAT-2005", "DOC-103", "Pediatrics", _d(0), "14:00", "Confirmed", "Annual Wellness Check-In", 4, False, "Email + SMS", "2:00 PM today — eligible for automated email reminder."),
            ("APT-4021", "PAT-2003", "DOC-105", "Dermatology", _d(0), "15:00", "Pending", "Routine Scheduled Follow-Up", 16, False, "Email", "Awaiting email reminder confirmation."),
            ("APT-4022", "PAT-2006", "DOC-106", "ENT & Audiology", _d(0), "15:30", "Booked", "Administrative Documentation Review", 5, False, "Email + SMS", "Afternoon slot scheduled."),
            ("APT-4023", "PAT-2008", "DOC-108", "General Medicine", _d(0), "16:00", "Cancelled", "Walk-In Urgent Scheduling Slot", 1, True, "Email", "Cancelled by patient at 11:15 IST."),
            ("APT-4024", "PAT-2010", "DOC-102", "Outpatient Cardiology", _d(0), "16:30", "Confirmed", "Routine Scheduled Follow-Up", 3, True, "Email + SMS", "Afternoon queue verified."),

            # UPCOMING (today + 1 to today + 6)
            ("APT-4025", "PAT-2008", "DOC-106", "ENT & Audiology", _d(1), "16:30", "Booked", "Referral Coordination Visit", 22, False, "Email", "Long lead time + late afternoon slot."),
            ("APT-4026", "PAT-2009", "DOC-105", "Dermatology", _d(1), "15:30", "Pending", "Routine Scheduled Follow-Up", 18, False, "Email", "Previous missed slot; email reminder recommended."),
            ("APT-4027", "PAT-2001", "DOC-101", "General Medicine", _d(1), "09:30", "Confirmed", "Administrative Documentation Review", 2, True, "Email + SMS", "High attendance reliability."),
            ("APT-4028", "PAT-2003", "DOC-105", "Dermatology", _d(2), "16:00", "Booked", "New Patient Intake & Consultation", 15, False, "Email", "Pending automated 2h reminder."),
            ("APT-4029", "PAT-2002", "DOC-102", "Outpatient Cardiology", _d(2), "10:00", "Confirmed", "Routine Scheduled Follow-Up", 4, True, "Email + SMS", "Morning slot confirmed."),
            ("APT-4030", "PAT-2005", "DOC-103", "Pediatrics", _d(3), "15:30", "Confirmed", "Annual Wellness Check-In", 5, False, "Email + SMS", "After-school slot."),
            ("APT-4031", "PAT-2004", "DOC-104", "Orthopedics", _d(3), "11:00", "Booked", "Routine Scheduled Follow-Up", 11, False, "Email", "Pre-visit confirmation scheduled."),
            ("APT-4032", "PAT-2007", "DOC-108", "General Medicine", _d(4), "09:00", "Confirmed", "Routine Scheduled Follow-Up", 3, True, "Email", "Confirmed early morning."),
            ("APT-4033", "PAT-2010", "DOC-102", "Outpatient Cardiology", _d(5), "09:30", "Confirmed", "Referral Coordination Visit", 6, True, "Email + SMS", "OPD 204 booking."),
            ("APT-4034", "PAT-2006", "DOC-106", "ENT & Audiology", _d(5), "11:30", "Booked", "Routine Scheduled Follow-Up", 9, True, "Email", "Standard morning slot."),
            ("APT-4035", "PAT-2008", "DOC-101", "General Medicine", _d(6), "17:00", "Pending", "Routine Scheduled Follow-Up", 24, False, "Email", "Late slot, reminder pending."),
        ]
        db.add_all([
            Appointment(
                id=a[0], patient_id=a[1], doctor_id=a[2], department=a[3],
                date=a[4], time=a[5], status=a[6], visit_reason=a[7],
                lead_time_days=a[8], reminder_sent=a[9], reminder_preference=a[10], notes=a[11],
            )
            for a in appts
        ])

    if db.query(Notification).count() == 0:
        db.add_all([
            Notification(
                id="notif-1",
                title="High No-Show Risk Flagged",
                detail="Upcoming late-afternoon slots have no reminder dispatched yet — scheduler active.",
                time="Just now", unread=True, type="warning",
            ),
            Notification(
                id="notif-2",
                title="Morning Check-Ins Complete",
                detail="General Medicine (Dr. Ananya Sharma) & Cardiology morning slots running on time.",
                time="30m ago", unread=True, type="success",
            ),
            Notification(
                id="notif-3",
                title="Doctor Availability Updated",
                detail="Dr. Sneha Menon (Ophthalmology) marked temporarily unavailable today.",
                time="2h ago", unread=False, type="info",
            ),
        ])

    if db.query(CsvImportLog).count() == 0:
        db.add(
            CsvImportLog(
                id="csv-seed-1",
                file_name="bengaluru_opd_sync.csv",
                timestamp=f"{_d(-1)} 18:10",
                total_rows=18,
                validated_rows=16,
                duplicates_removed=2,
                invalid_rows=0,
                normalized_fields=16,
                status="Aggregated & Synced",
                storage_location="local",
            )
        )

    db.commit()
