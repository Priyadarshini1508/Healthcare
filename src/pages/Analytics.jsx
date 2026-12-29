import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  Activity,
  BarChart3,
  HeartPulse,
  Layers,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClinic } from '../context/ClinicContext';
import { CLUSTERING_DATA } from '../data/mockClinicData';
import { analyticsService } from '../services/analyticsService';
import { api, API_BASE_URL } from '../services/api';

export default function Analytics() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { appointments, mlMetrics, dailyForecast, backendStatus, addToast } = useClinic();
  const [forecastTab, setForecastTab] = useState('daily'); // 'daily' | 'weekly' | 'department'
  const [horizonDays, setHorizonDays] = useState(6); // 6 vs 10 days lookback
  const [selectedClusterId, setSelectedClusterId] = useState(null);
  const [eda, setEda] = useState(null);
  const [edaBusy, setEdaBusy] = useState(false);
  const [edaCacheBust, setEdaCacheBust] = useState(Date.now());

  useEffect(() => {
    api.getEda().then(setEda).catch(() => {});
  }, []);

  const handleRegenerateEda = async () => {
    setEdaBusy(true);
    try {
      const data = await api.runEda();
      setEda(data);
      setEdaCacheBust(Date.now());
      addToast('EDA charts regenerated from dataset.', 'success');
    } catch (err) {
      addToast(err?.response?.data?.detail || 'Could not regenerate EDA charts.', 'error');
    } finally {
      setEdaBusy(false);
    }
  };
  const [demandForm, setDemandForm] = useState({
    dayOfWeek: 1,
    isWeekend: 0,
    month: new Date().getMonth() + 1,
    prevDayVolume: 34,
    rolling7dAvg: 33,
  });
  const [demandResult, setDemandResult] = useState(null);
  const [demandBusy, setDemandBusy] = useState(false);

  const runDemandPrediction = async (e) => {
    e.preventDefault();
    setDemandBusy(true);
    try {
      const res = await api.predictDemand({
        dayOfWeek: Number(demandForm.dayOfWeek),
        isWeekend: Number(demandForm.dayOfWeek) >= 5 ? 1 : 0,
        month: Number(demandForm.month),
        prevDayVolume: Number(demandForm.prevDayVolume),
        rolling7dAvg: Number(demandForm.rolling7dAvg),
      });
      setDemandResult(res);
    } finally {
      setDemandBusy(false);
    }
  };

  const clusterCohorts = useMemo(() => {
    if (mlMetrics?.clustering?.clusters?.length) {
      return mlMetrics.clustering.clusters.map((c) => ({
        ...c,
        timeWindow: c.timeWindow || `Avg Hour ${c.avgHour}:00`,
      }));
    }
    return CLUSTERING_DATA;
  }, [mlMetrics]);

  const dailySeries = useMemo(() => {
    if (backendStatus === 'connected' && dailyForecast.length > 0) {
      return dailyForecast;
    }
    return analyticsService.getDailyForecast(appointments, horizonDays, 5);
  }, [appointments, horizonDays, dailyForecast, backendStatus]);

  const weeklySeries = useMemo(() => {
    const total = appointments.length;
    return [
      { label: 'Dec W1', actual: 26, predicted: 25 },
      { label: 'Dec W2', actual: 31, predicted: 29 },
      { label: 'Dec W3', actual: Math.max(18, Math.round(total * 0.45)), predicted: 33 },
      { label: 'Dec W4 (Cur)', actual: Math.max(14, Math.round(total * 0.55)), predicted: 36 },
      { label: 'Jan W1 (Est)', actual: null, predicted: 39 },
      { label: 'Jan W2 (Est)', actual: null, predicted: 41 },
    ];
  }, [appointments.length]);

  const departmentSeries = useMemo(
    () => analyticsService.getDepartmentDemand(appointments),
    [appointments]
  );

  const activeSeries =
    forecastTab === 'daily'
      ? dailySeries
      : forecastTab === 'weekly'
      ? weeklySeries
      : departmentSeries;

  const visibleClusters = useMemo(() => {
    if (!selectedClusterId) return clusterCohorts;
    return clusterCohorts.filter((c) => c.id === selectedClusterId);
  }, [selectedClusterId, clusterCohorts]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Appointment Demand Forecasting */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                  Appointment Demand Forecasting
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200">
                  <Sparkles className="w-3 h-3" />
                  Historical Actual vs. Forecast
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Capacity planning trends separating observed historical volume (solid teal) from predicted demand (dashed indigo).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {forecastTab === 'daily' && (
              <select
                value={horizonDays}
                onChange={(e) => setHorizonDays(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] text-[#172B3A]"
              >
                <option value={6}>Last 6 + Next 5 Days</option>
                <option value={10}>Last 10 + Next 5 Days</option>
              </select>
            )}

            <div className="inline-flex rounded-xl bg-[#F7FAFA] p-1 border border-[#E2E8F0]">
              {[
                { id: 'daily', label: 'Daily Volume' },
                { id: 'weekly', label: 'Weekly Volume' },
                { id: 'department', label: 'Department Demand' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setForecastTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    forecastTab === tab.id
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#172B3A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {forecastTab === 'department' ? (
              <BarChart
                data={activeSeries}
                margin={{ top: 10, right: 16, left: -16, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="actual"
                  name="Observed Booked"
                  fill="#0D9488"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="predicted"
                  name="Forecasted Demand"
                  fill="#6366F1"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={activeSeries}
                margin={{ top: 10, right: 16, left: -16, bottom: 10 }}
              >
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="actual"
                  name="Historical Actual"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Demand"
                  stroke="#6366F1"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  fill="url(#predGrad)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Live ML Demand Regression Predictor */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Live ML Demand Forecasting (Regression)
            </h3>
            <p className="text-xs text-[#64748B]">
              Powered by trained <code className="font-mono">POST /api/ml/predict-demand</code>{' '}
              ({mlMetrics?.regression?.bestModel || 'Random Forest Regressor'}
              {mlMetrics?.regression?.models?.[0]?.r2 != null
                ? ` • R² = ${mlMetrics.regression.models[0].r2}`
                : ''}
              )
            </p>
          </div>
          {demandResult && (
            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-[#4F46E5] tabular-nums">
              Predicted Volume: {demandResult.predictedVolume} visits ({demandResult.modelUsed})
            </span>
          )}
        </div>

        <form onSubmit={runDemandPrediction} className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs items-end">
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Day of Week</label>
            <select
              value={demandForm.dayOfWeek}
              onChange={(e) => setDemandForm((p) => ({ ...p, dayOfWeek: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              <option value={0}>Monday</option>
              <option value={1}>Tuesday</option>
              <option value={2}>Wednesday</option>
              <option value={3}>Thursday</option>
              <option value={4}>Friday</option>
              <option value={5}>Saturday</option>
              <option value={6}>Sunday</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Month (1–12)</label>
            <input
              type="number"
              min="1"
              max="12"
              value={demandForm.month}
              onChange={(e) => setDemandForm((p) => ({ ...p, month: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">Prev Day Volume</label>
            <input
              type="number"
              min="1"
              max="200"
              value={demandForm.prevDayVolume}
              onChange={(e) => setDemandForm((p) => ({ ...p, prevDayVolume: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#172B3A] mb-1">7-Day Rolling Avg</label>
            <input
              type="number"
              step="0.5"
              min="1"
              max="200"
              value={demandForm.rolling7dAvg}
              onChange={(e) => setDemandForm((p) => ({ ...p, rolling7dAvg: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <button
            type="submit"
            disabled={demandBusy}
            className="py-2 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-300 text-white font-semibold"
          >
            {demandBusy ? 'Forecasting...' : 'Forecast Demand'}
          </button>
        </form>
      </div>

      {/* Appointment Clustering */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#172B3A]">
                  Appointment Clustering
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Slot Hour vs. Cancellation % across operational scheduling cohorts
                </p>
              </div>
            </div>
            {selectedClusterId && (
              <button
                type="button"
                onClick={() => setSelectedClusterId(null)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#CCFBF1]/70 text-[#115E59]"
              >
                Show All Clusters
              </button>
            )}
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 16, bottom: 16, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Hour of Day"
                  domain={[8.5, 17.5]}
                  tickFormatter={(v) => `${Math.floor(v)}:00`}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Cancellation %"
                  unit="%"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <ZAxis type="number" dataKey="z" range={[100, 500]} name="Volume" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {visibleClusters.map((cluster) => (
                  <Scatter
                    key={cluster.id}
                    name={cluster.name}
                    data={cluster.points}
                    fill={cluster.color}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-4">
          {clusterCohorts.map((cluster) => {
            const active = selectedClusterId === cluster.id;
            return (
              <button
                key={cluster.id}
                type="button"
                onClick={() =>
                  setSelectedClusterId((prev) =>
                    prev === cluster.id ? null : cluster.id
                  )
                }
                className={`w-full text-left bg-white rounded-xl border p-5 shadow-card transition-all ${
                  active ? 'border-[#0D9488] ring-1 ring-[#0D9488]' : 'border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: cluster.color }}
                    />
                    <div>
                      <h4 className="text-sm font-bold text-[#172B3A]">{cluster.name}</h4>
                      <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                        Time Pattern: {cluster.timeWindow}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A] text-[11px] font-bold tabular-nums">
                    {cluster.appointmentCount} visits ({cluster.sharePct}%)
                  </span>
                </div>

                <p className="text-xs text-[#64748B] mt-2.5 leading-relaxed">
                  {cluster.description}
                </p>

                <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between bg-[#F7FAFA] px-3 py-1.5 rounded-lg">
                    <span className="text-[#64748B] flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5" />
                      Cancel Rate
                    </span>
                    <span className="font-bold text-[#172B3A]">{cluster.noShowRate}%</span>
                  </div>
                  <div className="flex items-center justify-between bg-[#F7FAFA] px-3 py-1.5 rounded-lg">
                    <span className="text-[#64748B] flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5" />
                      Avg Lead
                    </span>
                    <span className="font-bold text-[#172B3A]">{cluster.avgLeadDays}d</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exploratory Data Analysis (Matplotlib EDA Charts from Backend) */}
      {eda && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#172B3A]">
                  Exploratory Data Analysis (EDA) — Matplotlib Charts
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Generated from <code className="font-mono">appointments_dataset.csv</code> ({eda.rows} rows × {eda.columns} cols • {eda.missingValues} missing • {eda.duplicates} duplicates)
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                disabled={edaBusy}
                onClick={handleRegenerateEda}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] hover:bg-white text-xs font-semibold text-[#172B3A] shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${edaBusy ? 'animate-spin' : ''}`} />
                {edaBusy ? 'Regenerating...' : 'Regenerate EDA'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Overall No-Show Rate</p>
              <p className="text-lg font-bold text-[#172B3A] tabular-nums">{eda.noShowRatePct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <p className="text-rose-700">Without Reminder</p>
              <p className="text-lg font-bold text-rose-700 tabular-nums">{eda.noShowWithoutReminderPct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-emerald-700">With Reminder</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">{eda.noShowWithReminderPct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
              <p className="text-[#4F46E5]">Peak Risk Hour</p>
              <p className="text-sm font-bold text-[#4F46E5] mt-1 tabular-nums">{eda.peakRiskHour}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {eda.charts.map((chart) => {
              const fullUrl = `${API_BASE_URL}${chart.url}?v=${edaCacheBust}`;
              return (
                <a
                  key={chart.file}
                  href={fullUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl border border-[#E2E8F0] overflow-hidden hover:border-[#0D9488] transition-colors bg-[#F7FAFA]"
                >
                  <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#172B3A]">{chart.title}</span>
                    <span className="text-[10px] font-semibold text-[#0D9488]">Open full ↗</span>
                  </div>
                  <img
                    src={fullUrl}
                    alt={chart.title}
                    className="w-full h-auto block bg-white"
                    loading="lazy"
                  />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
