import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  Clock,
  Edit3,
  Plus,
  Search,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClinic } from '../context/ClinicContext';
import { DEPARTMENTS } from '../data/mockClinicData';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const EMPTY_DOC_FORM = {
  id: null,
  name: '',
  department: DEPARTMENTS[0],
  specialization: '',
  room: 'OPD 110',
  phone: '+91 80 4120 1400',
  email: '',
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  shiftStart: '09:00',
  shiftEnd: '17:00',
  available: true,
  dailyCapacity: 12,
};

export default function DoctorManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const {
    doctors,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    setBookingContext,
  } = useClinic();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_DOC_FORM);

  const stats = useMemo(() => {
    const avail = doctors.filter((d) => d.available).length;
    return {
      total: doctors.length,
      available: avail,
      unavailable: doctors.length - avail,
    };
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((doc) => {
      const matchesDept = deptFilter === 'All' || doc.department === deptFilter;
      const matchesSearch =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.room.toLowerCase().includes(q);
      return matchesDept && matchesSearch;
    });
  }, [doctors, search, deptFilter]);

  const openAddModal = () => {
    setForm(EMPTY_DOC_FORM);
    setModalOpen(true);
  };

  const openEditModal = (e, doc) => {
    e.stopPropagation();
    setForm({
      id: doc.id,
      name: doc.name,
      department: doc.department,
      specialization: doc.specialization,
      room: doc.room,
      phone: doc.phone || '+1 (555) 810-1000',
      email: doc.email || '',
      workingDays: [...doc.workingDays],
      shiftStart: doc.shiftStart,
      shiftEnd: doc.shiftEnd,
      available: doc.available,
      dailyCapacity: doc.dailyCapacity || 12,
    });
    setModalOpen(true);
  };

  const toggleDay = (day) => {
    setForm((prev) => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await saveDoctorSchedule(form);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header & Summary Counts */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                Doctors &amp; Specialists
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] font-semibold text-[#172B3A] tabular-nums">
                  {stats.total} Total Doctors
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#CCFBF1]/70 text-[#115E59] font-semibold tabular-nums">
                  {stats.available} Available Today
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#64748B] font-semibold tabular-nums">
                  {stats.unavailable} Currently Unavailable
                </span>
              </div>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Doctor
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-100">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctors, rooms, or departments..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Departments ({doctors.length})</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Doctor Cards Grid */}
      {filteredDoctors.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card">
          <EmptyState
            title="No matching doctors found"
            description="Adjust your department filter or search query, or add a new doctor schedule."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredDoctors.map((doc) => (
            <div
              key={doc.id}
              onClick={() => navigate(`/doctors/${doc.id}`)}
              className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col justify-between gap-4 hover:border-[#0D9488]/60 hover:shadow-md cursor-pointer transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <AvatarWithFallback src={doc.photo} name={doc.name} size="lg" />
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#172B3A]">
                        {doc.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
                        {doc.department}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{doc.specialization}</p>
                    </div>
                  </div>

                  {/* Live Availability Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleDoctorAvailability(doc.id);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      doc.available ? 'bg-[#0D9488]' : 'bg-slate-300'
                    }`}
                    title={doc.available ? 'Mark unavailable' : 'Mark available'}
                    aria-label={`Toggle availability for ${doc.name}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        doc.available ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-[#64748B]">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Consultation Room
                    </span>
                    <span className="font-semibold text-[#172B3A]">{doc.room}</span>
                  </div>

                  <div className="flex items-center justify-between text-[#64748B]">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Working Hours
                    </span>
                    <span className="font-semibold text-[#172B3A] tabular-nums">
                      {doc.shiftStart} – {doc.shiftEnd}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[#64748B]">Working Days</span>
                    <div className="flex flex-wrap gap-1 justify-end">
                      {ALL_DAYS.map((day) => {
                        const active = doc.workingDays.includes(day);
                        return (
                          <span
                            key={day}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              active
                                ? 'bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A]'
                                : 'text-slate-300'
                            }`}
                          >
                            {day}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <StatusBadge
                  status={doc.available ? 'Available' : 'Cancelled'}
                  label={doc.available ? 'Available' : 'Unavailable'}
                />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => openEditModal(e, doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] hover:text-[#172B3A] hover:bg-[#F7FAFA]"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                  {doc.available && (
                    <button
                      type="button"
                      onClick={() => {
                        setBookingContext({ doctorId: doc.id, department: doc.department });
                        navigate('/book');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#CCFBF1]/70 text-[#115E59] hover:bg-[#CCFBF1] text-[11px] font-semibold"
                    >
                      <CalendarClock className="w-3 h-3" />
                      Book
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Doctor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Doctor Schedule' : 'Add Doctor to Directory'}
        subtitle="Configure outpatient room, department, shift hours, and active working days."
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:bg-[#F7FAFA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="doctor-schedule-form"
              className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              {form.id ? 'Save Changes' : 'Add Doctor'}
            </button>
          </>
        }
      >
        <form id="doctor-schedule-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Doctor Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Dr. Nora Takahashi"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Department
              </label>
              <select
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Consultation Room
              </label>
              <input
                type="text"
                value={form.room}
                onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Operational Specialization Label
            </label>
            <input
              type="text"
              value={form.specialization}
              onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
              placeholder="e.g., Outpatient Follow-Up Lead"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Shift Start
              </label>
              <input
                type="time"
                value={form.shiftStart}
                onChange={(e) => setForm((f) => ({ ...f, shiftStart: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums focus:outline-none focus:border-[#0D9488]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Shift End
              </label>
              <input
                type="time"
                value={form.shiftEnd}
                onChange={(e) => setForm((f) => ({ ...f, shiftEnd: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums focus:outline-none focus:border-[#0D9488]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Working Days
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_DAYS.map((day) => {
                const selected = form.workingDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F7FAFA]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
