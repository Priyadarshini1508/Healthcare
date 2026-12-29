import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpDown,
  BellRing,
  CheckCircle2,
  Cpu,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClinic } from '../context/ClinicContext';
import { DEPARTMENTS, ML_MODEL_METRICS } from '../data/mockClinicData';
import { api } from '../services/api';
import { analyticsService } from '../services/analyticsService';
import { formatShortDate, formatTime12h } from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

export default function NoShowPrediction() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManageReminders = user?.role === 'admin' || user?.role === 'staff';
  const {
    appointments,
    patients,
    doctors,
    riskQueue,
    mlMetrics,
    backendStatus,
    sendReminder,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();

  const [simInput, setSimInput] = useState({
    leadTimeDays: 14,
    priorAttendanceRate: 70,
    hourOfDay: 16,
    dayOfWeek: 4,
    reminderSent: false,
    department: DEPARTMENTS[0],
    modelName: '',
  });
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  const runLivePrediction = async (e) => {
    e.preventDefault();
    setSimLoading(true);
    try {
      const payload = {
        leadTimeDays: Number(simInput.leadTimeDays),
        priorAttendanceRate: Number(simInput.priorAttendanceRate),
        hourOfDay: Number(simInput.hourOfDay),
        dayOfWeek: Number(simInput.dayOfWeek),
        reminderSent: Boolean(simInput.reminderSent),
        department: simInput.department,
        ...(simInput.modelName ? { modelName: simInput.modelName } : {}),
      };
      const res = await api.predictNoShow(payload);
      setSimResult(res);
    } finally {
      setSimLoading(false);
    }
  };

  const [riskFilter, setRiskFilter] = useState('All');
  const [sortAsc, setSortAsc] = useState(false);

  const scoredUpcoming = useMemo(() => {
    const list =
      backendStatus === 'connected' && riskQueue.length > 0
        ? riskQueue
        : analyticsService.getUpcomingRiskQueue(appointments, patients, doctors);
    return sortAsc ? [...list].reverse() : list;
  }, [appointments, patients, doctors, riskQueue, backendStatus, sortAsc]);

  const modelMetricsList = useMemo(() => {
    if (mlMetrics?.classification?.models?.length) {
      return mlMetrics.classification.models;
    }
    return ML_MODEL_METRICS;
  }, [mlMetrics]);

  const counts = useMemo(
    () => ({
      total: scoredUpcoming.length,
      High: scoredUpcoming.filter((i) => i.risk.tier === 'High').length,
      Medium: scoredUpcoming.filter((i) => i.risk.tier === 'Medium').length,
      Low: scoredUpcoming.filter((i) => i.risk.tier === 'Low').length,
    }),
    [scoredUpcoming]
  );

  const filteredList = useMemo(() => {
    if (riskFilter === 'All') return scoredUpcoming;
    return scoredUpcoming.filter((item) => item.risk.tier === riskFilter);
  }, [scoredUpcoming, riskFilter]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#172B3A]">
              Appointment Attendance Intelligence
            </h2>
            <p className="text-xs text-[#64748B] mt-1 max-w-2xl leading-relaxed">
              Predicts appointment attendance risk using historical scheduling and operational patterns. Predictions support administrative planning and reminders only.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {['All', 'High', 'Medium', 'Low'].map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setRiskFilter(tier)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                riskFilter === tier
                  ? 'bg-[#6366F1] text-white border-[#6366F1]'
                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F7FAFA]'
              }`}
            >
              {tier} {tier !== 'All' && `(${counts[tier]})`}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Upcoming Appointments', value: counts.total, tier: 'All', color: 'text-[#172B3A]' },
          { label: 'High-Risk Appointments', value: counts.High, tier: 'High', color: 'text-rose-700' },
          { label: 'Medium-Risk Appointments', value: counts.Medium, tier: 'Medium', color: 'text-amber-700' },
          { label: 'Low-Risk Appointments', value: counts.Low, tier: 'Low', color: 'text-emerald-700' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setRiskFilter(card.tier)}
            className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4 text-left hover:border-[#6366F1] transition-colors"
          >
            <p className="text-xs font-semibold text-[#64748B]">{card.label}</p>
            <p className={`text-2xl font-bold tabular-nums mt-1.5 ${card.color}`}>
              {card.value}
            </p>
          </button>
        ))}
      </div>

      {/* Prediction Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172B3A]">
            Upcoming Operational Risk Queue ({filteredList.length})
          </h3>
          <button
            type="button"
            onClick={() => setSortAsc((s) => !s)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            Sort Risk {sortAsc ? 'Low → High' : 'High → Low'}
          </button>
        </div>

        {filteredList.length === 0 ? (
          <EmptyState
            title="No upcoming appointments in this risk category"
            description="Select All to review every upcoming scheduled appointment."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-4">Appointment Date</th>
                  <th className="py-3 px-4">Lead Time</th>
                  <th className="py-3 px-4">Prior Attendance</th>
                  <th className="py-3 px-4">Reminder</th>
                  <th className="py-3 px-4">No-Show Probability</th>
                  <th className="py-3 px-4">Risk Level</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredList.map((item) => {
                  const barColor =
                    item.risk.tier === 'High'
                      ? 'bg-rose-500'
                      : item.risk.tier === 'Medium'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                  return (
                    <tr key={item.id} className="hover:bg-[#F7FAFA] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarWithFallback
                            src={item.patient?.avatar}
                            name={item.patient?.fullName || 'Patient'}
                            size="xs"
                          />
                          <div>
                            <p className="font-semibold text-[#172B3A]">
                              {item.patient?.fullName || 'Patient'}
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {item.patient?.code}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-medium text-[#172B3A]">{item.doctor?.name}</p>
                        <p className="text-[11px] text-[#64748B]">{item.department}</p>
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#172B3A]">
                          {formatShortDate(item.date)}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {item.risk.dayOfWeek} • {formatTime12h(item.time)}
                        </p>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[#172B3A]">
                        {item.leadTimeDays} days
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[#172B3A]">
                        {item.risk.attendanceRate}%
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {item.reminderSent ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Sent
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-700">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${item.risk.probability}%` }}
                            />
                          </div>
                          <span className="font-bold tabular-nums text-[#172B3A] w-9 text-right">
                            {item.risk.probability}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={item.risk.tier} label={item.risk.tier} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManageReminders && !item.reminderSent && (
                            <button
                              type="button"
                              onClick={() => sendReminder(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6366F1] hover:bg-[#4F46E5] text-white text-[11px] font-semibold"
                              title="Send Reminder"
                            >
                              <BellRing className="w-3 h-3" />
                              Remind
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openAppointmentDrawer(item.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-[11px] font-semibold text-[#172B3A]"
                            title="View Appointment"
                          >
                            <Eye className="w-3 h-3" />
                          </button>
                          {canManageReminders && (
                            <button
                              type="button"
                              onClick={() => {
                                setBookingContext({
                                  mode: 'reschedule',
                                  appointmentId: item.id,
                                });
                                navigate('/book');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-[11px] font-semibold text-[#0D9488]"
                              title="Reschedule"
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive Live ML No-Show Predictor */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Live ML No-Show Predictor (Interactive Test)
            </h3>
            <p className="text-xs text-[#64748B]">
              Calls <code className="font-mono">POST /api/ml/predict-noshow</code> using trained scikit-learn models.
            </p>
          </div>
          {simResult && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#64748B]">
                Model: {simResult.modelUsed}
              </span>
              <StatusBadge
                status={simResult.tier}
                label={`${simResult.probability}% • ${simResult.tier} Risk`}
              />
            </div>
          )}
        </div>

        <form onSubmit={runLivePrediction} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs items-end">
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Lead Days</label>
            <input
              type="number"
              min="0"
              max="90"
              value={simInput.leadTimeDays}
              onChange={(e) => setSimInput((p) => ({ ...p, leadTimeDays: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Prior Attend %</label>
            <input
              type="number"
              min="0"
              max="100"
              value={simInput.priorAttendanceRate}
              onChange={(e) => setSimInput((p) => ({ ...p, priorAttendanceRate: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Slot Hour (24h)</label>
            <input
              type="number"
              min="9"
              max="17"
              value={simInput.hourOfDay}
              onChange={(e) => setSimInput((p) => ({ ...p, hourOfDay: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Department</label>
            <select
              value={simInput.department}
              onChange={(e) => setSimInput((p) => ({ ...p, department: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Algorithm</label>
            <select
              value={simInput.modelName}
              onChange={(e) => setSimInput((p) => ({ ...p, modelName: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              <option value="">Best Model</option>
              <option value="Logistic Regression">Logistic Regression</option>
              <option value="Random Forest">Random Forest</option>
              <option value="Decision Tree">Decision Tree</option>
              <option value="K-Nearest Neighbors (KNN)">KNN</option>
            </select>
          </div>
          <label className="flex items-center gap-2 py-2 cursor-pointer font-semibold text-[#172B3A]">
            <input
              type="checkbox"
              checked={simInput.reminderSent}
              onChange={(e) => setSimInput((p) => ({ ...p, reminderSent: e.target.checked }))}
              className="rounded border-slate-300 text-[#0D9488]"
            />
            Reminder Sent
          </label>
          <button
            type="submit"
            disabled={simLoading}
            className="py-2 px-4 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:bg-slate-300 text-white font-semibold"
          >
            {simLoading ? 'Predicting...' : 'Predict Risk'}
          </button>
        </form>
      </div>

      {/* Model Comparison Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-[#172B3A]">
            Classification Model Comparison
          </h3>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200">
            {mlMetrics?.dataset?.records
              ? `Trained on ${mlMetrics.dataset.records} Records via Scikit-learn (Non-Clinical)`
              : 'Illustrative Sample Performance (Non-Clinical Features Only)'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {modelMetricsList.map((model) => (
            <div
              key={model.name}
              className={`rounded-xl border p-4 shadow-card bg-white ${
                model.recommended ? 'border-[#6366F1]/60 ring-1 ring-indigo-100' : 'border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-[#172B3A] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#6366F1]" />
                  {model.name}
                </span>
                {model.recommended && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1]">
                    Sample Leader
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#172B3A] tabular-nums font-display">
                  {model.accuracy}%
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {mlMetrics?.dataset?.records ? 'Test Accuracy' : 'Sample Accuracy'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 text-[11px] tabular-nums">
                <div>
                  <p className="text-[#64748B]">Precision</p>
                  <p className="font-semibold text-[#172B3A]">{model.precision}%</p>
                </div>
                <div>
                  <p className="text-[#64748B]">Recall</p>
                  <p className="font-semibold text-[#172B3A]">{model.recall}%</p>
                </div>
                <div>
                  <p className="text-[#64748B]">ROC-AUC</p>
                  <p className="font-semibold text-[#172B3A]">{model.rocAuc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
