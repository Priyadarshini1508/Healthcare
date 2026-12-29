import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import {
  computeNoShowRisk,
  formatDisplayDate,
  formatTime12h,
} from '../../utils/clinicHelpers';
import Drawer from '../common/Drawer';
import AvatarWithFallback from '../ui/AvatarWithFallback';
import StatusBadge from '../ui/StatusBadge';

export default function AppointmentDetailDrawer() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManageBooking = user?.role === 'admin' || user?.role === 'staff';
  const {
    appointments,
    patients,
    doctors,
    activeAppointmentId,
    closeAppointmentDrawer,
    updateAppointmentStatus,
    cancelAppointment,
    sendReminder,
    setBookingContext,
  } = useClinic();

  const [confirmCancel, setConfirmCancel] = useState(false);

  const apt = appointments.find((a) => a.id === activeAppointmentId) || null;

  useEffect(() => {
    setConfirmCancel(false);
  }, [activeAppointmentId]);

  if (!apt) return null;

  const patient = patients.find((p) => p.id === apt.patientId);
  const doctor = doctors.find((d) => d.id === apt.doctorId);
  const risk = computeNoShowRisk(apt, appointments);
  const isActive = ['Booked', 'Confirmed', 'Pending'].includes(apt.status);

  const goToPatient = () => {
    closeAppointmentDrawer();
    if (patient) navigate(`/patients/${patient.id}`);
  };

  const goToDoctor = () => {
    closeAppointmentDrawer();
    if (doctor) navigate(`/doctors/${doctor.id}`);
  };

  const goToReschedule = () => {
    setBookingContext({ mode: 'reschedule', appointmentId: apt.id });
    closeAppointmentDrawer();
    navigate('/book');
  };

  return (
    <Drawer
      open={Boolean(apt)}
      onClose={closeAppointmentDrawer}
      title={`Appointment ${apt.id}`}
      subtitle={`${formatDisplayDate(apt.date)} • ${formatTime12h(apt.time)}`}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeAppointmentDrawer}
            className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#64748B]"
          >
            Close
          </button>
          {isActive && canManageBooking && (
            <div className="flex flex-wrap items-center gap-2">
              {!apt.reminderSent && (
                <button
                  type="button"
                  onClick={() => sendReminder(apt.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-[#6366F1] hover:bg-indigo-100 text-xs font-semibold"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Send Reminder
                </button>
              )}
              <button
                type="button"
                onClick={goToReschedule}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reschedule
              </button>
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Status Banner */}
        <div className="flex items-center justify-between p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Current Status
            </p>
            <div className="mt-1 flex items-center gap-2">
              <StatusBadge status={apt.status} />
              {apt.reminderSent && (
                <span className="text-[11px] font-medium text-[#0D9488] bg-[#CCFBF1]/60 px-2 py-0.5 rounded-full">
                  Reminder Sent
                </span>
              )}
            </div>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Attendance Risk
            </p>
            <div className="mt-1">
              <StatusBadge
                status={risk.tier}
                label={`${risk.tier} (${risk.probability}%)`}
              />
            </div>
          </div>
        </div>

        {/* Patient Card */}
        <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#0D9488]" />
              Patient
            </span>
            <button
              type="button"
              onClick={goToPatient}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
            >
              View Profile <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <AvatarWithFallback
              src={patient?.avatar}
              name={patient?.fullName || 'Patient'}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#172B3A]">
                {patient?.fullName || 'Patient'}
              </p>
              <p className="text-xs text-[#64748B] tabular-nums">
                {patient?.code} • {patient?.phone}
              </p>
            </div>
          </div>
        </div>

        {/* Doctor & Schedule Card */}
        <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
              Assigned Doctor &amp; Desk
            </span>
            <button
              type="button"
              onClick={goToDoctor}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
            >
              Doctor Profile <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <AvatarWithFallback
              src={doctor?.photo}
              name={doctor?.name || 'Doctor'}
              size="md"
            />
            <div>
              <p className="text-sm font-bold text-[#172B3A]">{doctor?.name}</p>
              <p className="text-xs text-[#64748B]">
                {apt.department} • {doctor?.room}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-2 text-[#172B3A]">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <span className="font-medium tabular-nums">{apt.date}</span>
            </div>
            <div className="flex items-center gap-2 text-[#172B3A]">
              <Clock className="w-3.5 h-3.5 text-[#64748B]" />
              <span className="font-medium tabular-nums">{formatTime12h(apt.time)}</span>
            </div>
          </div>
        </div>

        {/* Administrative Details */}
        <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2.5 text-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Scheduling Metadata
          </p>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-[#64748B]">Visit Reason</span>
            <span className="font-semibold text-[#172B3A]">{apt.visitReason}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-[#64748B]">Reminder Channel</span>
            <span className="font-semibold text-[#172B3A]">{apt.reminderPreference}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-[#64748B]">Booking Lead Time</span>
            <span className="font-semibold text-[#172B3A] tabular-nums">
              {apt.leadTimeDays} days
            </span>
          </div>
          <div className="pt-1">
            <p className="text-[#64748B] mb-1">Front-Desk Notes</p>
            <p className="p-2.5 rounded-lg bg-[#F7FAFA] text-[#172B3A] leading-relaxed">
              {apt.notes || 'No administrative notes recorded.'}
            </p>
          </div>
        </div>

        {/* Quick Status Updates */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Update Operational Status
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {['Confirmed', 'Completed', 'Pending', 'Missed'].map((st) => (
              <button
                key={st}
                type="button"
                disabled={apt.status === st}
                onClick={() => updateAppointmentStatus(apt.id, st)}
                className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                  apt.status === st
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-white border-[#E2E8F0] text-[#172B3A] hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Cancel Section with Confirmation (Admin & Staff only) */}
        {isActive && canManageBooking && (
          <div className="pt-2 border-t border-[#E2E8F0]">
            {!confirmCancel ? (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="w-full py-2.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <XCircle className="w-4 h-4" />
                Cancel Appointment
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
                <p className="text-xs font-semibold text-rose-900">
                  Confirm cancelling this slot? The time block will immediately reopen on the calendar.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#64748B]"
                  >
                    Keep Slot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cancelAppointment(apt.id);
                      setConfirmCancel(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    Confirm Cancellation
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>Operational &amp; Administrative Record Only</span>
        </div>
      </div>
    </Drawer>
  );
}

