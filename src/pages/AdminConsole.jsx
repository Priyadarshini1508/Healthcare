import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Mail,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { useClinic } from '../context/ClinicContext';

export default function AdminConsole() {
  const { addToast, refreshAll, mlMetrics } = useClinic();
  const [users, setUsers] = useState([]);
  const [emailStatus, setEmailStatus] = useState(null);
  const [emailLogs, setEmailLogs] = useState([]);
  const [testEmail, setTestEmail] = useState('');
  const [busy, setBusy] = useState('');

  const loadAdminData = useCallback(async () => {
    try {
      const [uData, eStatus, eLogs] = await Promise.all([
        api.getUsers(),
        api.getEmailStatus(),
        api.getEmailLogs(),
      ]);
      setUsers(uData);
      setEmailStatus(eStatus);
      setEmailLogs(eLogs);
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Failed to load admin console data.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRoleChange = async (userId, nextRole) => {
    setBusy(`role-${userId}`);
    try {
      await api.updateUserRole(userId, nextRole);
      addToast(`Updated user role to ${nextRole}.`, 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Could not update role.', 'error');
    } finally {
      setBusy('');
    }
  };

  const handleRetrain = async () => {
    setBusy('retrain');
    try {
      await api.retrainModels();
      await refreshAll();
      addToast('All ML models retrained & reloaded successfully.', 'success');
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Model retraining failed.', 'error');
    } finally {
      setBusy('');
    }
  };

  const handleRunScheduler = async () => {
    setBusy('scheduler');
    try {
      const res = await api.runEmailScheduler();
      addToast(`Scheduler checked reminders — ${res.dispatched} processed.`, 'success');
      await loadAdminData();
      await refreshAll();
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Scheduler trigger failed.', 'error');
    } finally {
      setBusy('');
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setBusy('test-email');
    try {
      const log = await api.sendTestEmail(testEmail.trim());
      if (log.status === 'sent') {
        addToast(`Test email delivered to ${log.recipientEmail}.`, 'success');
      } else {
        addToast(
          `Logged as '${log.status}' — add SMTP credentials in backend/.env for real inbox delivery.`,
          'warning'
        );
      }
      setTestEmail('');
      await loadAdminData();
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Test email failed.', 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1] text-[#0D9488] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#172B3A]">
              Admin Control Center (RBAC, Email &amp; ML Ops)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Restricted to Admin accounts only. Manage staff/doctor permissions, SMTP email reminders, and scikit-learn model retraining.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] hover:bg-white text-xs font-semibold text-[#172B3A]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Row 1: ML Ops + Email Scheduler Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ML Ops Card */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#6366F1]" />
              <h3 className="text-sm font-bold text-[#172B3A]">ML Model Operations</h3>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200">
              Admin Only
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Dataset Rows</p>
              <p className="text-lg font-bold text-[#172B3A] tabular-nums">
                {mlMetrics?.dataset?.records ?? '—'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Best Classifier</p>
              <p className="text-xs font-bold text-[#0D9488] mt-1">
                {mlMetrics?.classification?.bestModel ?? '—'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Best Regressor</p>
              <p className="text-xs font-bold text-[#6366F1] mt-1">
                {mlMetrics?.regression?.bestModel ?? '—'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy === 'retrain'}
            onClick={handleRetrain}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:bg-slate-300 text-white text-xs font-semibold shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${busy === 'retrain' ? 'animate-spin' : ''}`} />
            {busy === 'retrain' ? 'Retraining Models...' : 'Retrain All ML Models Now'}
          </button>
        </div>

        {/* Email Reminder Scheduler Card */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0D9488]" />
              <h3 className="text-sm font-bold text-[#172B3A]">SMTP Email &amp; Scheduler</h3>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                emailStatus?.configured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {emailStatus?.configured ? 'SMTP Live' : 'SMTP Not Configured'}
            </span>
          </div>

          <p className="text-xs text-[#64748B] leading-relaxed">
            {emailStatus?.message || 'Loading scheduler status...'}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy === 'scheduler'}
              onClick={handleRunScheduler}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-300 text-white text-xs font-semibold shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {busy === 'scheduler' ? 'Checking...' : 'Run Scheduler Now'}
            </button>
            <span className="text-[11px] text-[#64748B]">
              Window: {emailStatus?.reminderLeadHours ?? 2}h before slot
            </span>
          </div>

          <form onSubmit={handleSendTest} className="flex gap-2 pt-2 border-t border-slate-100">
            <input
              type="email"
              required
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Send test email to..."
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
            <button
              type="submit"
              disabled={busy === 'test-email'}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#0D9488] text-[#0D9488] hover:bg-[#0D9488] hover:text-white text-xs font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Test
            </button>
          </form>
        </div>
      </div>

      {/* User & Role Management Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#0D9488]" />
          <h3 className="text-sm font-bold text-[#172B3A]">
            User Accounts &amp; Role-Based Access ({users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Full Name</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Linked Doctor</th>
                <th className="py-2.5 px-4">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 tabular-nums text-[#64748B]">#{u.id}</td>
                  <td className="py-2.5 px-4 font-semibold text-[#172B3A]">{u.fullName}</td>
                  <td className="py-2.5 px-4 text-[#64748B]">{u.email}</td>
                  <td className="py-2.5 px-4 tabular-nums text-[#64748B]">
                    {u.doctorId || '—'}
                  </td>
                  <td className="py-2.5 px-4">
                    <select
                      value={u.role}
                      disabled={busy === `role-${u.id}`}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA] text-xs font-semibold capitalize"
                    >
                      <option value="admin">admin</option>
                      <option value="staff">staff</option>
                      <option value="doctor">doctor</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Email Audit Logs Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
          <Mail className="w-4 h-4 text-[#0D9488]" />
          <h3 className="text-sm font-bold text-[#172B3A]">
            Email Delivery Audit Log ({emailLogs.length})
          </h3>
        </div>
        {emailLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#64748B]">
            No emails sent or queued yet. Book an appointment, click Remind, or send a test email above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Recipient</th>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {emailLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 tabular-nums text-[#64748B] whitespace-nowrap">
                      {log.sentAt}
                    </td>
                    <td className="py-2.5 px-4 capitalize font-medium text-[#172B3A]">
                      {log.emailType}
                    </td>
                    <td className="py-2.5 px-4 text-[#172B3A]">{log.recipientEmail}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{log.subject}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          log.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : log.status === 'failed'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
