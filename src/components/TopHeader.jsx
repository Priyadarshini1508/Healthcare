import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  Search,
  Stethoscope,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClinic } from '../context/ClinicContext';
import { CLINIC_TODAY } from '../data/mockClinicData';
import { formatDisplayDate, formatTime12h } from '../utils/clinicHelpers';
import AvatarWithFallback from './ui/AvatarWithFallback';

export default function TopHeader({ onOpenMobile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const {
    patients,
    doctors,
    appointments,
    notifications,
    backendStatus,
    markAllNotificationsRead,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const searchRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const routeMeta = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/patients/register')) {
      return { crumbs: ['Directory', 'Patients'], title: 'Register Patient' };
    }
    if (p.startsWith('/patients/')) {
      const id = p.split('/')[2];
      const pat = patients.find((pt) => pt.id === id);
      return {
        crumbs: ['Directory', 'Patients'],
        title: pat ? pat.fullName : 'Patient Profile',
      };
    }
    if (p.startsWith('/patients')) {
      return { crumbs: ['Directory'], title: 'Patients' };
    }
    if (p.startsWith('/doctors/')) {
      const id = p.split('/')[2];
      const doc = doctors.find((d) => d.id === id);
      return {
        crumbs: ['Directory', 'Doctors'],
        title: doc ? doc.name : 'Doctor Profile',
      };
    }
    if (p.startsWith('/doctors')) {
      return { crumbs: ['Directory'], title: 'Doctors & Specialists' };
    }
    if (p.startsWith('/calendar')) {
      return { crumbs: ['Operations'], title: 'Appointment Calendar' };
    }
    if (p.startsWith('/book')) {
      return { crumbs: ['Operations'], title: 'Book Appointment' };
    }
    if (p.startsWith('/history')) {
      return { crumbs: ['Operations'], title: 'Appointment History' };
    }
    if (p.startsWith('/no-show')) {
      return { crumbs: ['Intelligence'], title: 'Appointment Attendance Intelligence' };
    }
    if (p.startsWith('/analytics')) {
      return { crumbs: ['Intelligence'], title: 'Operational Analytics' };
    }
    if (p.startsWith('/assistant')) {
      return { crumbs: ['Intelligence'], title: 'AI Administrative Assistant' };
    }
    if (p.startsWith('/reports')) {
      return { crumbs: ['Data & Reporting'], title: 'Reports & Data Management' };
    }
    if (p.startsWith('/admin')) {
      return { crumbs: ['Administration'], title: 'Admin Control Center' };
    }
    return { crumbs: ['Operations'], title: 'Overview' };
  }, [location.pathname, patients, doctors]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { patients: [], doctors: [], appointments: [] };

    const matchedPatients = patients
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const matchedDoctors = doctors
      .filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.department.toLowerCase().includes(q) ||
          d.room.toLowerCase().includes(q)
      )
      .slice(0, 3);

    const matchedAppointments = appointments
      .filter((a) => {
        const pat = patients.find((p) => p.id === a.patientId);
        const doc = doctors.find((d) => d.id === a.doctorId);
        return (
          a.id.toLowerCase().includes(q) ||
          a.department.toLowerCase().includes(q) ||
          a.date.includes(q) ||
          (pat?.fullName || '').toLowerCase().includes(q) ||
          (doc?.name || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 4);

    return {
      patients: matchedPatients,
      doctors: matchedDoctors,
      appointments: matchedAppointments,
    };
  }, [searchQuery, patients, doctors, appointments]);

  const hasResults =
    searchResults.patients.length > 0 ||
    searchResults.doctors.length > 0 ||
    searchResults.appointments.length > 0;

  const contextualCta = useMemo(() => {
    // Doctors have read/schedule-focused access (no front-desk booking or patient intake CTA)
    if (user?.role === 'doctor') return null;
    if (location.pathname === '/patients') {
      return {
        label: 'Register Patient',
        icon: UserPlus,
        onClick: () => navigate('/patients/register'),
      };
    }
    if (location.pathname === '/book') {
      return null;
    }
    return {
      label: 'Book Appointment',
      icon: Plus,
      onClick: () => {
        setBookingContext(null);
        navigate('/book');
      },
    };
  }, [location.pathname, navigate, setBookingContext, user?.role]);

  return (
    <header className="h-16 bg-white/95 backdrop-blur border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
      {/* Left: Mobile Trigger + Breadcrumb + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden p-2 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F7FAFA]"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
            <span className="text-[#0D9488] font-semibold">MediFlow AI</span>
            {routeMeta.crumbs.map((c) => (
              <React.Fragment key={c}>
                <ChevronRight className="w-3 h-3 text-slate-300" />
                <span>{c}</span>
              </React.Fragment>
            ))}
          </div>
          <h1 className="font-display font-bold text-[#172B3A] text-base sm:text-lg truncate leading-tight">
            {routeMeta.title}
          </h1>
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="relative flex-1 max-w-md hidden md:block" ref={searchRef}>
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search patients, doctors, or appointments..."
            className="w-full pl-10 pr-4 py-2 text-xs bg-[#F7FAFA] border border-[#E2E8F0] rounded-xl text-[#172B3A] placeholder:text-[#64748B]/70 focus:outline-none focus:bg-white focus:border-[#0D9488] focus:ring-2 focus:ring-teal-500/15 transition-all"
          />
        </div>

        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 mt-2 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
            {!hasResults ? (
              <div className="p-4 text-center text-xs text-[#64748B]">
                No matching patients, doctors, or appointments found.
              </div>
            ) : (
              <div className="p-2 space-y-2">
                {searchResults.patients.length > 0 && (
                  <div>
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      Patients
                    </p>
                    {searchResults.patients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          navigate(`/patients/${p.id}`);
                          setSearchQuery('');
                          setSearchFocused(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#CCFBF1]/40 text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-xs font-medium text-[#172B3A]">
                          <User className="w-3.5 h-3.5 text-[#0D9488]" />
                          {p.fullName}
                        </span>
                        <span className="text-[11px] tabular-nums text-[#64748B]">
                          {p.code} • {p.preferredDepartment}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults.doctors.length > 0 && (
                  <div>
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      Doctors
                    </p>
                    {searchResults.doctors.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          navigate(`/doctors/${d.id}`);
                          setSearchQuery('');
                          setSearchFocused(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#CCFBF1]/40 text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-xs font-medium text-[#172B3A]">
                          <Stethoscope className="w-3.5 h-3.5 text-[#0D9488]" />
                          {d.name}
                        </span>
                        <span className="text-[11px] text-[#64748B]">
                          {d.department}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults.appointments.length > 0 && (
                  <div>
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      Appointments (Open Drawer)
                    </p>
                    {searchResults.appointments.map((a) => {
                      const pat = patients.find((p) => p.id === a.patientId);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            openAppointmentDrawer(a.id);
                            setSearchQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7FAFA] text-left transition-colors"
                        >
                          <span className="text-xs font-medium text-[#172B3A]">
                            {pat?.fullName || 'Patient'} — {a.department}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#64748B]">
                            {a.date} {formatTime12h(a.time)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Date, Contextual CTA, Notifications, User Profile */}
      <div className="flex items-center gap-2.5">
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] text-xs font-medium text-[#64748B] tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>{formatDisplayDate(CLINIC_TODAY)}</span>
        </div>

        {contextualCta && (
          <button
            type="button"
            onClick={contextualCta.onClick}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <contextualCta.icon className="w-3.5 h-3.5" />
            {contextualCta.label}
          </button>
        )}

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#64748B] transition-colors"
            aria-label="Open notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#6366F1] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#172B3A]">
                  Operational Alerts ({unreadCount})
                </span>
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-[11px] font-semibold text-[#0D9488] hover:text-[#0F766E] flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark read
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 ${n.unread ? 'bg-[#CCFBF1]/20' : 'bg-white'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#172B3A]">{n.title}</p>
                      <span className="text-[10px] text-[#64748B] shrink-0">{n.time}</span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                      {n.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Backend Status Pill */}
        <span
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
            backendStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : backendStatus === 'offline'
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : 'bg-slate-50 text-slate-600 border-slate-200'
          }`}
          title={
            backendStatus === 'connected'
              ? 'Connected to live FastAPI backend at http://localhost:8000'
              : 'Using local fallback state'
          }
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              backendStatus === 'connected'
                ? 'bg-emerald-500'
                : backendStatus === 'offline'
                ? 'bg-amber-500'
                : 'bg-slate-400 animate-pulse'
            }`}
          />
          {backendStatus === 'connected' ? 'API Live' : backendStatus === 'offline' ? 'Local Mode' : 'Syncing'}
        </span>

        {/* User Profile + Sign Out */}
        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#E2E8F0]">
          <AvatarWithFallback
            name={user?.role ? user.role.toUpperCase() : 'ST'}
            size="sm"
            tone="teal"
          />
          <div className="hidden xl:block leading-tight">
            <p className="text-xs font-semibold text-[#172B3A] capitalize">{user?.role || 'staff'}</p>
            <p className="text-[10px] text-[#64748B]">Signed in</p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-[#64748B] transition-colors"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
