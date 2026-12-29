import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import {
  CLINIC_TODAY,
  DEPARTMENTS,
  STANDARD_TIME_SLOTS,
  VISIT_REASONS,
} from '../data/mockClinicData';
import { formatDisplayDate, formatTime12h } from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';

const STEPS = [
  { num: 1, label: 'Select Patient' },
  { num: 2, label: 'Department & Doctor' },
  { num: 3, label: 'Date & Time' },
  { num: 4, label: 'Appointment Details' },
  { num: 5, label: 'Review & Confirm' },
];

export default function AppointmentBooking() {
  const navigate = useNavigate();
  const {
    patients,
    doctors,
    appointments,
    bookingContext,
    setBookingContext,
    bookAppointment,
    rescheduleAppointment,
    hasSlotConflict,
  } = useClinic();

  const [mode, setMode] = useState('book'); // 'book' | 'reschedule'
  const [step, setStep] = useState(1);
  const [selectedAptId, setSelectedAptId] = useState('');

  const [patientSearch, setPatientSearch] = useState('');
  const [patientId, setPatientId] = useState(patients[0]?.id || '');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [doctorId, setDoctorId] = useState(doctors[0]?.id || '');
  const [date, setDate] = useState(CLINIC_TODAY);
  const [time, setTime] = useState('');
  const [visitReason, setVisitReason] = useState(VISIT_REASONS[0]);
  const [reminderPreference, setReminderPreference] = useState('SMS + Email');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!bookingContext) return;
    if (bookingContext.mode === 'reschedule' && bookingContext.appointmentId) {
      const apt = appointments.find((a) => a.id === bookingContext.appointmentId);
      if (apt) {
        setMode('reschedule');
        setSelectedAptId(apt.id);
        setPatientId(apt.patientId);
        setDepartment(apt.department);
        setDoctorId(apt.doctorId);
        setDate(apt.date);
        setTime('');
        setVisitReason(apt.visitReason || VISIT_REASONS[0]);
        setReminderPreference(apt.reminderPreference || 'SMS + Email');
        setNotes(apt.notes || '');
        setStep(3);
        return;
      }
    }

    setMode('book');
    if (bookingContext.patientId) setPatientId(bookingContext.patientId);
    if (bookingContext.department) setDepartment(bookingContext.department);
    if (bookingContext.doctorId) {
      setDoctorId(bookingContext.doctorId);
      const doc = doctors.find((d) => d.id === bookingContext.doctorId);
      if (doc) setDepartment(doc.department);
    }
    if (bookingContext.date) setDate(bookingContext.date);
    if (bookingContext.time) setTime(bookingContext.time);
    setStep(1);
  }, [bookingContext, appointments, doctors]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [patients, patientSearch]);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  const selectedPatient = patients.find((p) => p.id === patientId);
  const selectedDoctor = deptDoctors.find((d) => d.id === doctorId) || deptDoctors[0];

  const handleDepartmentChange = (nextDept) => {
    setDepartment(nextDept);
    const first =
      doctors.find((d) => d.department === nextDept && d.available) ||
      doctors.find((d) => d.department === nextDept);
    if (first) setDoctorId(first.id);
    setTime('');
  };

  const canProceed = () => {
    if (step === 1) return Boolean(patientId);
    if (step === 2) return Boolean(selectedDoctor && selectedDoctor.available);
    if (step === 3) return Boolean(date && time);
    return true;
  };

  const handleConfirm = async () => {
    if (mode === 'reschedule' && selectedAptId) {
      const res = await rescheduleAppointment(selectedAptId, date, time, selectedDoctor?.id);
      if (res?.ok) {
        setBookingContext(null);
        navigate('/calendar');
      }
      return;
    }

    const res = await bookAppointment({
      patientId,
      doctorId: selectedDoctor.id,
      department,
      date,
      time,
      visitReason,
      reminderPreference,
      notes,
    });
    if (res?.ok) {
      setBookingContext(null);
      navigate('/calendar');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
      {/* Header + Mode Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
            {mode === 'reschedule' ? (
              <RefreshCw className="w-5 h-5" />
            ) : (
              <CalendarClock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              {mode === 'reschedule'
                ? `Reschedule Appointment (${selectedAptId})`
                : 'Guided Appointment Booking'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Step {step} of 5 • Conflict-protected outpatient scheduling
            </p>
          </div>
        </div>

        {mode === 'reschedule' && (
          <button
            type="button"
            onClick={() => {
              setMode('book');
              setSelectedAptId('');
              setBookingContext(null);
              setStep(1);
            }}
            className="text-xs font-semibold text-[#0D9488] hover:underline"
          >
            Switch to New Booking
          </button>
        )}
      </div>

      {/* 5-Step Progress Indicator */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[540px]">
          {STEPS.map((s, idx) => {
            const done = step > s.num;
            const active = step === s.num;
            return (
              <React.Fragment key={s.num}>
                <button
                  type="button"
                  onClick={() => {
                    if (s.num < step) setStep(s.num);
                  }}
                  className="flex items-center gap-2 text-left"
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                      done
                        ? 'bg-[#0D9488] text-white'
                        : active
                        ? 'bg-[#0D9488] text-white ring-4 ring-[#CCFBF1]'
                        : 'bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : s.num}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      active || done ? 'text-[#172B3A]' : 'text-[#64748B]'
                    }`}
                  >
                    {s.label}
                  </span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-3 ${
                      step > s.num ? 'bg-[#0D9488]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Step Content Card */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-5">
        {/* STEP 1: SELECT PATIENT */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">Step 1 — Select Patient</h3>
                <p className="text-xs text-[#64748B]">
                  Search existing outpatient records or register a new patient.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/patients/register')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#CCFBF1]/70 text-[#115E59] hover:bg-[#CCFBF1] text-xs font-semibold self-start"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register New Patient
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Search by patient name, ID (PT-2001), or phone..."
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
              {filteredPatients.map((p) => {
                const selected = p.id === patientId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPatientId(p.id);
                      if (!bookingContext?.department) {
                        handleDepartmentChange(p.preferredDepartment);
                      }
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                      selected
                        ? 'border-[#0D9488] bg-[#CCFBF1]/30 ring-1 ring-[#0D9488]'
                        : 'border-[#E2E8F0] hover:bg-[#F7FAFA]'
                    }`}
                  >
                    <AvatarWithFallback src={p.avatar} name={p.fullName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#172B3A] truncate">
                        {p.fullName}
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums truncate">
                        {p.code} • {p.phone}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: SELECT DEPARTMENT & DOCTOR */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Step 2 — Select Department &amp; Doctor
              </h3>
              <p className="text-xs text-[#64748B]">
                Choose the outpatient desk and an available physician.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => handleDepartmentChange(dept)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    department === dept
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F7FAFA]'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {deptDoctors.map((doc) => {
                const selected = selectedDoctor?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={!doc.available}
                    onClick={() => {
                      setDoctorId(doc.id);
                      setTime('');
                    }}
                    className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-all ${
                      !doc.available
                        ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                        : selected
                        ? 'border-[#0D9488] bg-[#CCFBF1]/30 ring-1 ring-[#0D9488]'
                        : 'border-[#E2E8F0] hover:border-[#0D9488]/60'
                    }`}
                  >
                    <AvatarWithFallback src={doc.photo} name={doc.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#172B3A] truncate">{doc.name}</p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {doc.specialization}
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                        {doc.room} • {doc.shiftStart}–{doc.shiftEnd}
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge
                          status={doc.available ? 'Available' : 'Cancelled'}
                          label={doc.available ? 'Available' : 'Unavailable'}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: SELECT DATE & TIME */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Step 3 — Select Date &amp; Time
                </h3>
                <p className="text-xs text-[#64748B]">
                  {selectedDoctor?.name} ({department} • {selectedDoctor?.room})
                </p>
              </div>
              <input
                type="date"
                value={date}
                min={CLINIC_TODAY}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTime('');
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none focus:border-[#0D9488]"
              />
            </div>

            {!selectedDoctor?.available ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Selected doctor is currently marked unavailable. Go back to Step 2 to pick an available doctor.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5 pt-1">
                {STANDARD_TIME_SLOTS.map((slot) => {
                  const occupied = hasSlotConflict(
                    selectedDoctor.id,
                    date,
                    slot,
                    mode === 'reschedule' ? selectedAptId : null
                  );
                  const isSelected = time === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={occupied}
                      onClick={() => setTime(slot)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold tabular-nums border transition-all flex items-center justify-center gap-1 ${
                        occupied
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                          : isSelected
                          ? 'bg-[#0D9488] border-[#0D9488] text-white shadow-sm'
                          : 'bg-white border-[#0D9488]/60 text-[#0D9488] hover:bg-[#CCFBF1]/40'
                      }`}
                    >
                      {occupied && <Lock className="w-3 h-3 shrink-0" />}
                      {formatTime12h(slot)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* STEP 4: APPOINTMENT DETAILS */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Step 4 — Appointment Details
              </h3>
              <p className="text-xs text-[#64748B]">
                Administrative scheduling purpose and patient reminder preference.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Administrative Visit Reason
                </label>
                <select
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                >
                  {VISIT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Reminder Preference
                </label>
                <select
                  value={reminderPreference}
                  onChange={(e) => setReminderPreference(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                >
                  <option value="SMS + Email">SMS + Email (Recommended)</option>
                  <option value="SMS">SMS Text Message</option>
                  <option value="Email">Email Notification</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Additional Administrative Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Wheelchair escort requested at entrance."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: REVIEW AND CONFIRM */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Step 5 — Review &amp; Confirm
              </h3>
              <p className="text-xs text-[#64748B]">
                Verify all administrative scheduling details before saving.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Patient</p>
                <p className="font-bold text-[#172B3A] mt-0.5">{selectedPatient?.fullName}</p>
                <p className="text-[#64748B] tabular-nums">{selectedPatient?.code}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">
                  Doctor &amp; Department
                </p>
                <p className="font-bold text-[#172B3A] mt-0.5">{selectedDoctor?.name}</p>
                <p className="text-[#64748B]">
                  {department} • {selectedDoctor?.room}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Date &amp; Time</p>
                <p className="font-bold text-[#0D9488] mt-0.5 tabular-nums flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDisplayDate(date)} at {formatTime12h(time)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">
                  Reason &amp; Reminder
                </p>
                <p className="font-semibold text-[#172B3A] mt-0.5">{visitReason}</p>
                <p className="text-[#64748B]">Reminder: {reminderPreference}</p>
              </div>
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:text-[#172B3A] disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          {step < 5 ? (
            <button
              type="button"
              disabled={!canProceed()}
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              Next Step
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {mode === 'reschedule' ? 'Confirm Reschedule' : 'Confirm Booking'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
