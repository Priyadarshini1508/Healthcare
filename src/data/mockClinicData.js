// Real-time local clinic date helper (YYYY-MM-DD)
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
export const CLINIC_TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export const CLINIC_BANNER_IMAGE =
  'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1400&q=80';

export const DEPARTMENTS = [
  'General Medicine',
  'Outpatient Cardiology',
  'Orthopedics',
  'Pediatrics',
  'Dermatology',
  'ENT & Audiology',
  'Ophthalmology',
];

export const VISIT_REASONS = [
  'New Patient Intake & Consultation',
  'Routine Scheduled Follow-Up',
  'Annual Wellness Check-In',
  'Referral Coordination Visit',
  'Administrative Documentation Review',
  'Walk-In Urgent Scheduling Slot',
];

export const STANDARD_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
];

export const PATIENT_AVATAR_PRESETS = [];

// Live data is loaded from FastAPI + SQLite (no hardcoded Western dummy arrays)
export const INITIAL_NOTIFICATIONS = [];
export const INITIAL_DOCTORS = [];
export const INITIAL_PATIENTS = [];
export const INITIAL_APPOINTMENTS = [];

export const ML_MODEL_METRICS = [];
export const CLUSTERING_DATA = [];

export const CLINIC_POLICY_FAQS = [
  {
    id: 'faq-timings',
    title: 'Clinic Operating Hours & Shift Windows',
    category: 'Timings',
    answer:
      'MediFlow AI Multispecialty Clinic, Indiranagar (Bengaluru) operates Monday through Friday from 09:00 to 17:30 IST, and Saturday from 09:00 to 14:00 IST (select Pediatrics & Ophthalmology desks). Front-desk check-in opens at 08:30 IST.',
  },
  {
    id: 'faq-booking',
    title: 'Standard Appointment Booking Workflow',
    category: 'Booking',
    answer:
      'Appointments are booked in 30-minute slots via the Book Appointment wizard with automatic conflict protection and Email + SMS reminders.',
  },
  {
    id: 'faq-cancellation',
    title: 'Cancellation & Rescheduling Policy',
    category: 'Policy',
    answer:
      'Patients may reschedule or cancel appointments at no fee up to 12 hours prior to the scheduled slot. Arrivals more than 20 minutes late without notice are marked as Missed.',
  },
  {
    id: 'faq-departments',
    title: 'Available Outpatient Departments',
    category: 'Departments',
    answer:
      'Indiranagar, Bengaluru desks: General Medicine (OPD 102–104), Outpatient Cardiology (OPD 204), Pediatrics (OPD 108), Orthopedics (OPD 301), Dermatology (OPD 210), ENT & Audiology (OPD 215), and Ophthalmology (OPD 305).',
  },
  {
    id: 'faq-noshow',
    title: 'Automated Email & Attendance Reminder SOP',
    category: 'Operations',
    answer:
      'Automated email reminders run via APScheduler every minute and dispatch 2 hours prior to each slot (e.g., 12:00 PM for a 2:00 PM appointment).',
  },
];

const nextDayDate = (() => {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

const twoDaysDate = (() => {
  const d = new Date(now);
  d.setDate(d.getDate() + 2);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

export const SAMPLE_CSV_TEXT = `patient_name,doctor_name,department,date,time,status,visit_reason
Aarav Mehta,Dr. Ananya Sharma,General Medicine,${nextDayDate},10:00,Confirmed,Routine Scheduled Follow-Up
Priya Subramanian,Dr. Rajesh Nair,Outpatient Cardiology,${twoDaysDate},09:30,Booked,Annual Wellness Check-In
Nikhil Verma,Dr. Vikram Deshmukh,Orthopedics,${twoDaysDate},2:00 PM,Booked,New Patient Intake & Consultation
Aarav Mehta,Dr. Ananya Sharma,General Medicine,${nextDayDate},09:30,Confirmed,Routine Scheduled Follow-Up
Meenakshi Sundaram,Dr. Kavya Iyer,Pediatrics,${twoDaysDate},10:30,Confirmed,Annual Wellness Check-In
Invalid Row Missing Date,Dr. Ananya Sharma,General Medicine,,11:00,Booked,Routine Scheduled Follow-Up`;
