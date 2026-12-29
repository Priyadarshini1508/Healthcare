import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bot,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  HeartPulse,
  History,
  LayoutDashboard,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClinic } from '../context/ClinicContext';

export const NAV_GROUPS = [
  {
    label: 'OPERATIONS',
    items: [
      { path: '/overview', label: 'Overview', icon: LayoutDashboard, roles: ['admin', 'staff', 'doctor'] },
      { path: '/calendar', label: 'Appointment Calendar', icon: CalendarDays, roles: ['admin', 'staff', 'doctor'] },
      { path: '/book', label: 'Book Appointment', icon: CalendarClock, roles: ['admin', 'staff'] },
      { path: '/history', label: 'Appointment History', icon: History, roles: ['admin', 'staff', 'doctor'] },
    ],
  },
  {
    label: 'DIRECTORY',
    items: [
      { path: '/patients', label: 'Patients', icon: Users, roles: ['admin', 'staff'] },
      { path: '/doctors', label: 'Doctors', icon: Stethoscope, roles: ['admin', 'staff', 'doctor'] },
    ],
  },
  {
    label: 'INTELLIGENCE',
    items: [
      { path: '/no-show', label: 'No-Show Prediction', icon: Activity, accent: 'indigo', roles: ['admin', 'staff', 'doctor'] },
      { path: '/analytics', label: 'Analytics', icon: HeartPulse, accent: 'indigo', roles: ['admin', 'staff'] },
      { path: '/assistant', label: 'AI Assistant', icon: Bot, accent: 'indigo', roles: ['admin', 'staff', 'doctor'] },
    ],
  },
  {
    label: 'DATA & REPORTING',
    items: [
      { path: '/reports', label: 'Reports', icon: FileSpreadsheet, roles: ['admin', 'staff'] },
    ],
  },
  {
    label: 'ADMINISTRATION',
    items: [
      { path: '/admin', label: 'Admin Console', icon: ShieldAlert, roles: ['admin'] },
    ],
  },
];

export default function Sidebar({ mobileOpen, onCloseMobile }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { kpis, sidebarCollapsed, setSidebarCollapsed, setBookingContext } = useClinic();
  const currentRole = user?.role || 'staff';
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(currentRole)),
  })).filter((group) => group.items.length > 0);

  const handleLinkClick = (path) => {
    if (path === '/book') {
      setBookingContext(null);
    }
    onCloseMobile?.();
  };

  const renderSidebarBody = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;

    return (
      <aside
        className={`${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        } h-full bg-white border-r border-[#E2E8F0] flex flex-col justify-between select-none transition-all duration-200`}
      >
        <div>
          {/* Logo & Collapse Toggle */}
          <div className="h-16 px-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                navigate('/overview');
                onCloseMobile?.();
              }}
              className="flex items-center gap-2.5 text-left min-w-0 group"
              title="MediFlow AI — Overview"
            >
              <div className="w-9 h-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shadow-sm group-hover:bg-[#0F766E] transition-colors shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display font-bold text-[#172B3A] text-[15px] tracking-tight truncate">
                      MediFlow AI
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#CCFBF1]/70 text-[#115E59]">
                      OPS
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-tight truncate">
                    Clinic Operations
                  </p>
                </div>
              )}
            </button>

            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#172B3A]"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#172B3A] transition-colors shrink-0"
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            )}
          </div>

          {/* Navigation Groups */}
          <nav className="p-3 space-y-5 overflow-y-auto max-h-[calc(100vh-175px)]">
            {visibleGroups.map((group) => (
              <div key={group.label}>
                {!collapsed ? (
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]/80">
                    {group.label}
                  </p>
                ) : (
                  <div className="h-px bg-slate-100 mx-2 mb-2" />
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isIndigo = item.accent === 'indigo';
                    const isActiveRoute =
                      location.pathname === item.path ||
                      (item.path === '/patients' && location.pathname.startsWith('/patients')) ||
                      (item.path === '/doctors' && location.pathname.startsWith('/doctors'));

                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => handleLinkClick(item.path)}
                        title={collapsed ? item.label : undefined}
                        className={`w-full flex items-center ${
                          collapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2.5 rounded-xl text-[13px] transition-all ${
                          isActiveRoute
                            ? isIndigo
                              ? 'bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-indigo-200/70'
                              : 'bg-[#CCFBF1]/65 text-[#115E59] font-semibold ring-1 ring-[#0D9488]/20'
                            : 'text-[#64748B] hover:bg-[#F7FAFA] hover:text-[#172B3A] font-medium'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActiveRoute
                                ? isIndigo
                                  ? 'text-[#6366F1]'
                                  : 'text-[#0D9488]'
                                : isIndigo
                                ? 'text-[#6366F1]/75'
                                : 'text-[#64748B]'
                            }`}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </span>

                        {!collapsed && item.path === '/overview' && (
                          <span
                            className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-full font-semibold ${
                              isActiveRoute
                                ? 'bg-white text-[#0D9488]'
                                : 'bg-slate-100 text-[#64748B]'
                            }`}
                          >
                            {kpis.todayCount}
                          </span>
                        )}
                        {!collapsed && item.path === '/assistant' && !isActiveRoute && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-indigo-50 text-[#6366F1]">
                            AI
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Governance Statement Footer */}
        <div className="p-3 border-t border-slate-100 bg-[#F7FAFA]">
          {collapsed ? (
            <div
              className="w-10 h-10 mx-auto rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0D9488]"
              title="Operational & Administrative Support Only — Non-Clinical System."
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 shadow-card">
              <div className="flex items-start gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#172B3A] leading-snug capitalize">
                    Role: {currentRole} Access
                  </p>
                  <p className="text-[10px] text-[#64748B] mt-1 flex items-center gap-1">
                    <ClipboardCheck className="w-3 h-3 text-[#0D9488]" />
                    {currentRole === 'admin'
                      ? 'Full RBAC, ML & Email Ops'
                      : currentRole === 'staff'
                      ? 'Desk, Booking & ETL Ops'
                      : 'Own Schedule & Risk View'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  };

  return (
    <>
      <div className="hidden lg:block shrink-0 h-screen sticky top-0 no-print">
        {renderSidebarBody(false)}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#172B3A]/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{renderSidebarBody(true)}</div>
        </div>
      )}
    </>
  );
}
