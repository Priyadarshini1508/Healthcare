import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Printer,
  UploadCloud,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import {
  CLINIC_TODAY,
  DEPARTMENTS,
  SAMPLE_CSV_TEXT,
} from '../data/mockClinicData';
import {
  downloadCsvFile,
  formatDisplayDate,
  formatTime12h,
} from '../utils/clinicHelpers';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';
import { api } from '../services/api';
import { generateAIReport } from '../services/genAIService';

const PIPELINE_STEPS = [
  'Upload',
  'Validate',
  'Clean',
  'Transform',
  'Aggregate',
  'Complete',
];

export default function Reports() {
  const {
    appointments,
    patients,
    doctors,
    csvLogs,
    previewCsv,
    commitCsvImport,
  } = useClinic();

  const [dragging, setDragging] = useState(false);
  const [stagedFile, setStagedFile] = useState(null); // { fileName, preview }
  const [pipelineStage, setPipelineStage] = useState(0); // 0..6
  const fileInputRef = useRef(null);

  // Report Generator controls
  const [reportType, setReportType] = useState('daily');
  const [fromDate, setFromDate] = useState('2026-12-10');
  const [toDate, setToDate] = useState('2026-12-31');
  const [filterEntity, setFilterEntity] = useState('All');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
const [aiReportSummary, setAiReportSummary] = useState('');

const [aiReport, setAiReport] = useState(null);
const [aiLoading, setAiLoading] = useState(false);
const [aiError, setAiError] = useState('');

const handleGenerateAIReport = async () => {
  if (aiLoading) return;

  setAiLoading(true);
  setAiError('');
  setAiReport(null);

  try {
    const result = await generateAIReport({
      reportType,
      fromDate:
        reportType === 'daily' ? CLINIC_TODAY : fromDate,
      toDate:
        reportType === 'daily' ? CLINIC_TODAY : toDate,
      filterEntity:
        reportType === 'daily' || reportType === 'weekly'
          ? 'All'
          : filterEntity,
      clinicData: {
        doctors,
        appointments,
        today: CLINIC_TODAY,
      },
    });

    setAiReport(result);
  } catch (error) {
    setAiError(
      error.message || 'Unable to generate AI report.'
    );
  } finally {
    setAiLoading(false);
  }
};

  const stageCsvData = async (text, fileName) => {
    const preview = await previewCsv(text, fileName);
    setStagedFile({ fileName, preview });
    setPipelineStage(preview?.error ? 1 : 5); // Ready at Aggregate awaiting confirmation
  };

  const handleFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      await stageCsvData(String(ev.target?.result || ''), file.name);
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!stagedFile || stagedFile.preview.error) return;
    await commitCsvImport(stagedFile.preview, stagedFile.fileName);
    setPipelineStage(6);
    setStagedFile(null);
  };

  const openReportPreview = async () => {
    setPreviewModalOpen(true);
    setAiReportSummary('');
    try {
      const params = {
        reportType,
        fromDate,
        toDate,
        ...(filterEntity !== 'All' ? { entityId: filterEntity } : {}),
      };
      const data = await api.generateReport(params);
      if (data?.aiSummary) setAiReportSummary(data.aiSummary);
    } catch {
      // optional AI narrative
    }
  };

  const reportData = useMemo(() => {
    const inRange = appointments.filter(
      (a) => (!fromDate || a.date >= fromDate) && (!toDate || a.date <= toDate)
    );

    if (reportType === 'daily') {
      const rows = appointments
        .filter((a) => a.date === CLINIC_TODAY)
        .sort((a, b) => a.time.localeCompare(b.time))
        .map((a) => {
          const p = patients.find((pt) => pt.id === a.patientId);
          const d = doctors.find((dc) => dc.id === a.doctorId);
          return [
            formatTime12h(a.time),
            p?.fullName || a.patientId,
            d?.name || a.doctorId,
            a.department,
            a.status,
          ];
        });
      return {
        title: `Daily Operations Report — ${formatDisplayDate(CLINIC_TODAY)}`,
        headers: ['Time', 'Patient', 'Doctor', 'Department', 'Status'],
        rows,
        summary: {
          total: rows.length,
          completed: rows.filter((r) => r[4] === 'Completed').length,
          cancelled: rows.filter((r) => ['Cancelled', 'Missed'].includes(r[4])).length,
        },
        filename: `mediflow_daily_${CLINIC_TODAY}.csv`,
      };
    }

    if (reportType === 'weekly') {
      const rows = inRange.slice(0, 25).map((a) => {
        const p = patients.find((pt) => pt.id === a.patientId);
        const d = doctors.find((dc) => dc.id === a.doctorId);
        return [
          `${a.date} ${formatTime12h(a.time)}`,
          p?.fullName || a.patientId,
          d?.name || a.doctorId,
          a.department,
          a.status,
        ];
      });
      return {
        title: `Weekly Scheduling Report (${fromDate} to ${toDate})`,
        headers: ['Date & Time', 'Patient', 'Doctor', 'Department', 'Status'],
        rows,
        summary: {
          total: inRange.length,
          completed: inRange.filter((a) => a.status === 'Completed').length,
          cancelled: inRange.filter((a) => ['Cancelled', 'Missed'].includes(a.status)).length,
        },
        filename: `mediflow_weekly_${CLINIC_TODAY}.csv`,
      };
    }

    if (reportType === 'doctor') {
      const targetDocs =
        filterEntity === 'All' ? doctors : doctors.filter((d) => d.id === filterEntity);
      const rows = targetDocs.map((doc) => {
        const docApts = inRange.filter((a) => a.doctorId === doc.id);
        const completed = docApts.filter((a) => a.status === 'Completed').length;
        const cancelled = docApts.filter((a) =>
          ['Cancelled', 'Missed'].includes(a.status)
        ).length;
        return [
          doc.name,
          doc.department,
          `${doc.shiftStart}–${doc.shiftEnd}`,
          `${docApts.length} (${completed} done / ${cancelled} missed)`,
          doc.available ? 'Available' : 'Cancelled',
        ];
      });
      return {
        title: 'Doctor-Wise Operational Utilization Report',
        headers: ['Doctor', 'Department', 'Shift Hours', 'Appointments', 'Availability'],
        rows,
        summary: {
          total: inRange.length,
          completed: inRange.filter((a) => a.status === 'Completed').length,
          cancelled: inRange.filter((a) => ['Cancelled', 'Missed'].includes(a.status)).length,
        },
        filename: `mediflow_doctors_${CLINIC_TODAY}.csv`,
      };
    }

    // department
    const targetDepts =
      filterEntity === 'All'
        ? DEPARTMENTS
        : DEPARTMENTS.filter((d) => d === filterEntity);
    const rows = targetDepts.map((dept) => {
      const deptApts = inRange.filter((a) => a.department === dept);
      const completed = deptApts.filter((a) => a.status === 'Completed').length;
      const cancelled = deptApts.filter((a) =>
        ['Cancelled', 'Missed'].includes(a.status)
      ).length;
      const rate =
        deptApts.length === 0
          ? 100
          : Math.round(((deptApts.length - cancelled) / deptApts.length) * 100);
      return [
        dept,
        `${deptApts.length}`,
        `${completed}`,
        `${cancelled}`,
        `${rate}% fulfillment`,
      ];
    });
    return {
      title: 'Department-Wise Performance Report',
      headers: ['Department', 'Total Volume', 'Completed', 'Cancelled/Missed', 'Fulfillment'],
      rows,
      summary: {
        total: inRange.length,
        completed: inRange.filter((a) => a.status === 'Completed').length,
        cancelled: inRange.filter((a) => ['Cancelled', 'Missed'].includes(a.status)).length,
      },
      filename: `mediflow_departments_${CLINIC_TODAY}.csv`,
    };
  }, [reportType, fromDate, toDate, filterEntity, appointments, patients, doctors]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Section 1: CSV Data Import & 6-Step Visual Pipeline */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                CSV Data Import &amp; Cleaning Pipeline
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Upload appointment CSV records, inspect validation &amp; duplicate checks, and confirm import into live operations.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => stageCsvData(SAMPLE_CSV_TEXT, 'sample_clinic_export.csv')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Load Sample CSV Preview
          </button>
        </div>

        {/* 6-Step Visual Stepper */}
        <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] overflow-x-auto">
          <div className="flex items-center justify-between min-w-[540px]">
            {PIPELINE_STEPS.map((label, idx) => {
              const stepNum = idx + 1;
              const completed = pipelineStage >= stepNum;
              return (
                <React.Fragment key={label}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        completed
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {completed ? <Check className="w-3.5 h-3.5" /> : stepNum}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        completed ? 'text-[#172B3A]' : 'text-[#64748B]'
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 mx-2.5 ${
                        pipelineStage > stepNum ? 'bg-[#0D9488]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer?.files?.[0];
            if (file) handleFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-all ${
            dragging
              ? 'border-[#0D9488] bg-[#CCFBF1]/30'
              : 'border-slate-300 bg-[#F7FAFA] hover:border-[#0D9488]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <UploadCloud className="w-7 h-7 text-[#0D9488] mx-auto mb-2" />
          <p className="text-sm font-bold text-[#172B3A]">
            Drag &amp; drop appointment CSV file or click to browse
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Validates columns, strips duplicates, and normalizes dates &amp; 12h/24h times prior to import.
          </p>
        </div>

        {/* Staged Preview Before Import */}
        {stagedFile && (
          <div className="rounded-xl border border-[#0D9488]/40 bg-[#F7FAFA] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Import Preview: {stagedFile.fileName}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Review validation results before syncing into MediFlow AI live state.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStagedFile(null);
                    setPipelineStage(0);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#64748B]"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={
                    Boolean(stagedFile.preview.error) ||
                    stagedFile.preview.validRows.length === 0
                  }
                  onClick={handleConfirmImport}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 text-white text-xs font-semibold shadow-sm"
                >
                  Confirm Import ({stagedFile.preview.validRows.length} rows)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                <p className="text-[#64748B]">Row Count</p>
                <p className="text-lg font-bold text-[#172B3A]">
                  {stagedFile.preview.totalRows}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                <p className="text-[#64748B]">Valid Records</p>
                <p className="text-lg font-bold text-emerald-700">
                  {stagedFile.preview.validRows.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                <p className="text-[#64748B]">Invalid Records</p>
                <p className="text-lg font-bold text-rose-700">
                  {stagedFile.preview.invalidRows.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                <p className="text-[#64748B]">Duplicate Records</p>
                <p className="text-lg font-bold text-amber-700">
                  {stagedFile.preview.duplicateRows.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                <p className="text-[#64748B]">Date/Time Normalized</p>
                <p className="text-lg font-bold text-[#0D9488]">
                  {stagedFile.preview.normalizedCount}
                </p>
              </div>
            </div>

            {stagedFile.preview.validRows.length > 0 && (
              <div className="overflow-x-auto bg-white rounded-xl border border-[#E2E8F0]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#64748B]">
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Patient</th>
                      <th className="py-2 px-3">Doctor</th>
                      <th className="py-2 px-3">Normalized Date &amp; Time</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stagedFile.preview.validRows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="py-2 px-3 tabular-nums text-[#64748B]">#{r.rowNumber}</td>
                        <td className="py-2 px-3 font-semibold text-[#172B3A]">{r.patientName}</td>
                        <td className="py-2 px-3 text-[#64748B]">{r.doctorName}</td>
                        <td className="py-2 px-3 tabular-nums text-[#172B3A]">
                          {r.date} {formatTime12h(r.time)}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Report Generator */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
            Operational Report Generator
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Select report type, date range, and clinic scope to generate a preview with CSV export and print-ready PDF output.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value);
                setFilterEntity('All');
              }}
              className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Report</option>
              <option value="doctor">Doctor-wise Report</option>
              <option value="department">Department-wise Report</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              {reportType === 'doctor'
                ? 'Doctor Scope'
                : reportType === 'department'
                ? 'Department Scope'
                : 'Clinic Scope'}
            </label>
            <select
              value={filterEntity}
              disabled={reportType === 'daily' || reportType === 'weekly'}
              onChange={(e) => setFilterEntity(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] disabled:opacity-50"
            >
              <option value="All">All Clinics / Specialists</option>
              {reportType === 'doctor' &&
                doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              {reportType === 'department' &&
                DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={openReportPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm"
          >
            <Eye className="w-4 h-4" />
            Generate Report Preview
          </button>
        </div>
      </div>


      {/* Generative AI Report Section */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#172B3A]">
              AI-Powered Appointment Report
            </h3>

            <p className="text-xs text-[#64748B] mt-1">
              Generate administrative insights using the
              selected report filters and Gemini AI.
              Daily reports use the clinic's current demo date.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerateAIReport}
            disabled={aiLoading}
            className="px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold"
          >
            {aiLoading
              ? 'Generating AI Report...'
              : 'Generate AI Report'}
          </button>
        </div>

        {aiError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {aiError}
          </div>
        )}

        {aiLoading && (
          <p className="text-xs text-[#6366F1] animate-pulse">
            Analyzing appointment records and generating insights...
          </p>
        )}

        {aiReport && (
          <div className="space-y-4 border-t border-[#E2E8F0] pt-4">

            <div>
              <h4 className="text-sm font-bold text-[#172B3A]">
                {aiReport.title}
              </h4>

              <p className="text-xs text-[#64748B] mt-1">
                {aiReport.fromDate} to {aiReport.toDate}
                {' | Scope: '}
                {aiReport.filterEntity || 'All'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Total', aiReport.summary.total],
                ['Completed', aiReport.summary.completed],
                ['Cancelled', aiReport.summary.cancelled],
                ['Missed', aiReport.summary.missed],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]"
                >
                  <p className="text-xs text-[#64748B]">
                    {label}
                  </p>
                  <p className="text-xl font-bold text-[#172B3A]">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ['Completion Rate', aiReport.summary.completionRate],
                ['Cancellation Rate', aiReport.summary.cancellationRate],
                ['No-show Rate', aiReport.summary.noShowRate],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="p-3 rounded-xl bg-indigo-50 border border-indigo-100"
                >
                  <p className="text-xs text-[#64748B]">
                    {label}
                  </p>
                  <p className="text-lg font-bold text-[#6366F1]">
                    {value == null ? 'N/A' : `${value}%`}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#172B3A]">
                Executive Summary
              </h4>
              <p className="text-xs leading-relaxed whitespace-pre-wrap">
                {aiReport.executiveSummary}
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#172B3A]">
                Key Observations
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed">
                {aiReport.keyObservations.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#172B3A]">
                Attendance and Cancellation Analysis
              </h4>
              <p className="text-xs leading-relaxed whitespace-pre-wrap">
                {aiReport.attendanceAnalysis}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-2">
              <h4 className="text-sm font-bold text-[#0D9488]">
                AI Recommendations
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed">
                {aiReport.recommendations.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <h4 className="text-sm font-bold text-amber-700">
                Report Limitations
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed">
                {aiReport.limitations.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>

          </div>
        )}
      </div>



      {/* Pipeline Audit Log */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-[#172B3A]">Data Ingestion Audit Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">File</th>
                <th className="py-2.5 px-4">Rows</th>
                <th className="py-2.5 px-4">Validated</th>
                <th className="py-2.5 px-4">Duplicates Removed</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {csvLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 tabular-nums text-[#64748B]">{log.timestamp}</td>
                  <td className="py-2.5 px-4 font-semibold text-[#172B3A]">{log.fileName}</td>
                  <td className="py-2.5 px-4 tabular-nums">{log.totalRows}</td>
                  <td className="py-2.5 px-4 tabular-nums font-semibold text-emerald-700">
                    {log.validatedRows}
                  </td>
                  <td className="py-2.5 px-4 tabular-nums text-amber-700">
                    {log.duplicatesRemoved}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Preview Modal */}
      <Modal
        open={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        title={reportData.title}
        subtitle={`Generated by MediFlow AI • ${formatDisplayDate(CLINIC_TODAY)}`}
        maxWidth="max-w-3xl"
        footer={
          <>
            <a
              href={api.getExportPdfUrl({
                reportType,
                fromDate,
                toDate,
                ...(filterEntity !== 'All' ? { entityId: filterEntity } : {}),
              })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-[#4F46E5]"
            >
              <Download className="w-3.5 h-3.5" />
              Export PDF (Backend)
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsvFile(reportData.filename, reportData.headers, reportData.rows)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </>
        }
      >
        <div className="print-only-area space-y-4">
          {aiReportSummary && (
            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-[#172B3A] whitespace-pre-line leading-relaxed">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#4F46E5] mb-1">
                AI Operational Summary (Backend Grounded)
              </p>
              {aiReportSummary}
            </div>
          )}
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Total Records</p>
              <p className="text-lg font-bold text-[#172B3A] tabular-nums">
                {reportData.summary.total}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-emerald-700">Completed</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">
                {reportData.summary.completed}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <p className="text-rose-700">Cancelled / Missed</p>
              <p className="text-lg font-bold text-rose-700 tabular-nums">
                {reportData.summary.cancelled}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((r, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-semibold text-[#172B3A] tabular-nums">
                      {r[0]}
                    </td>
                    <td className="py-2.5 px-3 text-[#172B3A]">{r[1]}</td>
                    <td className="py-2.5 px-3 text-[#64748B]">{r[2]}</td>
                    <td className="py-2.5 px-3 text-[#64748B]">{r[3]}</td>
                    <td className="py-2.5 px-3">
                      {[
                        'Booked',
                        'Confirmed',
                        'Completed',
                        'Pending',
                        'Cancelled',
                        'Missed',
                        'Available',
                      ].includes(r[4]) ? (
                        <StatusBadge status={r[4]} />
                      ) : (
                        <span className="font-semibold text-[#172B3A] tabular-nums">{r[4]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </div>
  );
}
