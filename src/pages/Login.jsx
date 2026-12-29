import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    email: 'admin@mediflowai.in',
    password: 'Admin@123',
    role: 'Full Access + RBAC + ML + Email',
  },
  {
    label: 'Staff',
    email: 'staff@mediflowai.in',
    password: 'Staff@123',
    role: 'Desk Operations & Booking',
  },
  {
    label: 'Doctor',
    email: 'ananya.sharma@mediflowai.in',
    password: 'Doctor@123',
    role: 'Own Schedule & Patients Only',
  },
];

export default function Login() {
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('admin@mediflowai.in');
  const [password, setPassword] = useState('Admin@123');
  const [role, setRole] = useState('staff');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role,
        });
      }
      navigate('/overview', { replace: true });
    } catch (err) {
      const detail =
        err?.response?.data?.detail ||
        'Unable to reach backend API at http://localhost:8000. Ensure FastAPI is running.';
      setError(typeof detail === 'string' ? detail : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
        {/* Left Branding Panel */}
        <div className="md:col-span-5 bg-gradient-to-br from-[#0D9488] to-[#115E59] text-white p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-lg leading-tight">MediFlow AI</p>
                <p className="text-[11px] text-teal-100">Indiranagar, Bengaluru</p>
              </div>
            </div>

            <h1 className="font-display text-2xl font-bold leading-snug">
              AI-Powered Healthcare Scheduling &amp; Operational Analytics
            </h1>
            <p className="text-xs text-teal-50/90 mt-3 leading-relaxed">
              Role-protected platform powered by React, FastAPI, SQLAlchemy, Scikit-learn ML models, automated email reminders, Pandas ETL, and grounded AI.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100 mb-2">
                Select Role Demo Account
              </p>
              <div className="space-y-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setEmail(acc.email);
                      setPassword(acc.password);
                      setError('');
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-left transition-colors text-xs"
                  >
                    <p className="font-semibold leading-tight">{acc.label}</p>
                    <p className="text-[10px] text-teal-100 mt-0.5">{acc.role}</p>
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-teal-100 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Administrative &amp; operational support only (non-clinical).
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-7 sm:p-9">
          <div className="inline-flex rounded-xl bg-[#F7FAFA] p-1 border border-[#E2E8F0] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="font-display text-xl font-bold text-[#172B3A]">
            {mode === 'login' ? 'Sign in to MediFlow AI' : 'Create a clinic account'}
          </h2>
          <p className="text-xs text-[#64748B] mt-1 mb-6">
            {mode === 'login'
              ? 'Each role (Admin, Staff, Doctor) receives tailored permissions and dashboards.'
              : 'New self-registered accounts receive Staff or Doctor access; Admin roles are promoted by an Admin.'}
          </p>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nikhil Verma"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@mediflowai.in"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Account Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                >
                  <option value="staff">Staff (Front Desk Operations)</option>
                  <option value="doctor">Doctor (Provider View)</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-300 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  {submitting ? 'Signing in...' : 'Sign In'}
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  {submitting ? 'Creating Account...' : 'Create Account'}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
