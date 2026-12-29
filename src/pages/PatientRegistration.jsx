import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ClipboardList,
  Phone,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { CLINIC_TODAY, DEPARTMENTS, PATIENT_AVATAR_PRESETS } from '../data/mockClinicData';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';

const INITIAL_FORM = {
  fullName: '',
  dob: '',
  age: '',
  gender: 'Female',
  phone: '',
  email: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  preferredDepartment: DEPARTMENTS[0],
  adminNotes: '',
  avatar: PATIENT_AVATAR_PRESETS[0],
};

export default function PatientRegistration() {
  const navigate = useNavigate();
  const { registerPatient } = useClinic();
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});

  const computeAgeFromDob = (dobStr) => {
    if (!dobStr) return '';
    const dob = new Date(dobStr);
    if (Number.isNaN(dob.getTime())) return '';
    const ref = new Date(CLINIC_TODAY);
    let age = ref.getFullYear() - dob.getFullYear();
    const m = ref.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && ref.getDate() < dob.getDate())) age--;
    return age >= 0 && age <= 120 ? String(age) : '';
  };

  const validateField = (name, value) => {
    switch (name) {
      case 'fullName':
        return value.trim().length < 2 ? 'Full name is required.' : '';
      case 'dob':
        return !value ? 'Date of birth is required.' : '';
      case 'age':
        return !value || Number(value) < 0 || Number(value) > 120
          ? 'Enter a valid age (0–120).'
          : '';
      case 'phone':
        return value.replace(/\D/g, '').length < 7
          ? 'Enter a valid contact phone number.'
          : '';
      case 'email':
        return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
          ? 'Enter a valid email address.'
          : '';
      case 'address':
        return value.trim().length < 5 ? 'Residential address is required.' : '';
      case 'emergencyContactName':
        return value.trim().length < 2 ? 'Emergency contact person is required.' : '';
      case 'emergencyContactPhone':
        return value.replace(/\D/g, '').length < 7
          ? 'Emergency contact phone number is required.'
          : '';
      default:
        return '';
    }
  };

  const handleChange = (field, value) => {
    setForm((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'dob') {
        const calcAge = computeAgeFromDob(value);
        if (calcAge !== '') updated.age = calcAge;
      }
      return updated;
    });
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: validateField(field, value) }));
    }
  };

  const handleBlur = (field) => {
    setErrors((prev) => ({ ...prev, [field]: validateField(field, form[field]) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const requiredFields = [
      'fullName',
      'dob',
      'age',
      'phone',
      'email',
      'address',
      'emergencyContactName',
      'emergencyContactPhone',
    ];
    const nextErrors = {};
    requiredFields.forEach((f) => {
      const msg = validateField(f, form[f]);
      if (msg) nextErrors[f] = msg;
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const created = await registerPatient(form);
    if (created?.id) {
      navigate(`/patients/${created.id}`);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fadeIn">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/patients')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Patients Directory
        </button>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
          Administrative Intake Only
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Avatar Selection */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-3">
              Patient Identity Preview
            </p>
            <div className="flex flex-col items-center text-center py-2">
              <AvatarWithFallback
                src={form.avatar}
                name={form.fullName || 'New Patient'}
                size="xl"
              />
              <p className="text-sm font-bold text-[#172B3A] mt-3">
                {form.fullName.trim() || 'New Outpatient'}
              </p>
              <p className="text-xs text-[#64748B]">{form.preferredDepartment}</p>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-[11px] font-semibold text-[#64748B] mb-2.5">
                Select Avatar Preset or Initials
              </p>
              <div className="flex flex-wrap gap-2">
                {PATIENT_AVATAR_PRESETS.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => handleChange('avatar', url)}
                    className={`rounded-full p-0.5 transition-all ${
                      form.avatar === url
                        ? 'ring-2 ring-[#0D9488] ring-offset-2'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <AvatarWithFallback src={url} name={`Preset ${idx + 1}`} size="sm" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleChange('avatar', '')}
                  className={`w-9 h-9 rounded-full border text-[11px] font-bold flex items-center justify-center ${
                    form.avatar === ''
                      ? 'bg-[#CCFBF1] text-[#115E59] border-[#0D9488]'
                      : 'bg-[#F7FAFA] text-[#64748B] border-[#E2E8F0]'
                  }`}
                >
                  AB
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: 4 Structured Intake Sections */}
        <div className="lg:col-span-8 space-y-5">
          {/* 1. Personal Information */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <User className="w-4 h-4 text-[#0D9488]" />
              <h3 className="text-sm font-bold text-[#172B3A]">1. Personal Information</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => handleChange('fullName', e.target.value)}
                  onBlur={() => handleBlur('fullName')}
                  placeholder="e.g., Jordan Alvarez"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] focus:bg-white focus:outline-none ${
                    errors.fullName ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.fullName && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Date of Birth <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.dob}
                  onChange={(e) => handleChange('dob', e.target.value)}
                  onBlur={() => handleBlur('dob')}
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none ${
                    errors.dob ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.dob && <p className="text-[11px] text-rose-600 mt-1">{errors.dob}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                    Age <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.age}
                    onChange={(e) => handleChange('age', e.target.value)}
                    onBlur={() => handleBlur('age')}
                    placeholder="34"
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none ${
                      errors.age ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                    }`}
                  />
                  {errors.age && <p className="text-[11px] text-rose-600 mt-1">{errors.age}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => handleChange('gender', e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Non-Binary">Non-Binary</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Contact Information */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Phone className="w-4 h-4 text-[#0D9488]" />
              <h3 className="text-sm font-bold text-[#172B3A]">2. Contact Information</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  onBlur={() => handleBlur('phone')}
                  placeholder="+1 (555) 390-1122"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none ${
                    errors.phone ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.phone && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  onBlur={() => handleBlur('email')}
                  placeholder="jordan.alvarez@email.com"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] focus:bg-white focus:outline-none ${
                    errors.email ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.email && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.email}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => handleChange('address', e.target.value)}
                  onBlur={() => handleBlur('address')}
                  placeholder="Street address, unit/apt, city"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] focus:bg-white focus:outline-none ${
                    errors.address ? 'border-rose-400' : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.address && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.address}</p>
                )}
              </div>
            </div>
          </div>

          {/* 3. Emergency Contact */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-[#172B3A]">3. Emergency Contact</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Contact Person <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.emergencyContactName}
                  onChange={(e) => handleChange('emergencyContactName', e.target.value)}
                  onBlur={() => handleBlur('emergencyContactName')}
                  placeholder="e.g., Elena Alvarez"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] focus:bg-white focus:outline-none ${
                    errors.emergencyContactName
                      ? 'border-rose-400'
                      : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.emergencyContactName && (
                  <p className="text-[11px] text-rose-600 mt-1">
                    {errors.emergencyContactName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  value={form.emergencyContactPhone}
                  onChange={(e) => handleChange('emergencyContactPhone', e.target.value)}
                  onBlur={() => handleBlur('emergencyContactPhone')}
                  placeholder="+1 (555) 908-3344"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none ${
                    errors.emergencyContactPhone
                      ? 'border-rose-400'
                      : 'border-[#E2E8F0] focus:border-[#0D9488]'
                  }`}
                />
                {errors.emergencyContactPhone && (
                  <p className="text-[11px] text-rose-600 mt-1">
                    {errors.emergencyContactPhone}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 4. Administrative Information */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Building2 className="w-4 h-4 text-[#0D9488]" />
              <h3 className="text-sm font-bold text-[#172B3A]">
                4. Administrative Information
              </h3>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Preferred Department
                </label>
                <select
                  value={form.preferredDepartment}
                  onChange={(e) => handleChange('preferredDepartment', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Administrative Notes (Scheduling / Accessibility / Reminder Preferences)
                </label>
                <textarea
                  rows={3}
                  value={form.adminNotes}
                  onChange={(e) => handleChange('adminNotes', e.target.value)}
                  placeholder="e.g., Prefers morning appointments, SMS reminders enabled."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate('/patients')}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:bg-[#F7FAFA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Save Patient
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
