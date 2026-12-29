import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  CLINIC_TODAY,
  INITIAL_APPOINTMENTS,
  INITIAL_DOCTORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PATIENTS,
} from '../data/mockClinicData';
import { diffDays } from '../utils/clinicHelpers';
import { patientService } from '../services/patientService';
import { doctorService } from '../services/doctorService';
import { appointmentService } from '../services/appointmentService';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

const ClinicContext = createContext(null);

export function ClinicProvider({ children }) {
  const { user } = useAuth();
  const [patients, setPatients] = useState(INITIAL_PATIENTS);
  const [doctors, setDoctors] = useState(INITIAL_DOCTORS);
  const [appointments, setAppointments] = useState(INITIAL_APPOINTMENTS);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [toasts, setToasts] = useState([]);
  const [bookingContext, setBookingContext] = useState(null);
  const [activeAppointmentId, setActiveAppointmentId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [backendStatus, setBackendStatus] = useState('connecting'); // 'connected' | 'offline' | 'connecting'
  const [mlMetrics, setMlMetrics] = useState(null);
  const [riskQueue, setRiskQueue] = useState([]);
  const [dailyForecast, setDailyForecast] = useState([]);

  const [csvLogs, setCsvLogs] = useState([
    {
      id: 'csv-seed-1',
      fileName: 'december_outpatient_sync.csv',
      timestamp: '2026-12-24 18:10',
      totalRows: 18,
      validatedRows: 16,
      duplicatesRemoved: 2,
      invalidRows: 0,
      normalizedFields: 16,
      status: 'Aggregated & Synced',
    },
  ]);

  const addToast = useCallback((message, type = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback((title, detail, type = 'info') => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title,
        detail,
        time: 'Just now',
        unread: true,
        type,
      },
      ...prev,
    ]);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [patData, docData, aptData, notifData, logData, metricsData, riskData, forecastData] =
        await Promise.all([
          api.getPatients(),
          api.getDoctors(),
          api.getAppointments(),
          api.getNotifications(),
          api.getCsvLogs(),
          api.getMlMetrics(),
          api.getRiskQueue(),
          api.getDailyForecast({ daysBack: 6, daysForward: 5 }),
        ]);
      setPatients(patData);
      setDoctors(docData);
      setAppointments(aptData);
      setNotifications(notifData);
      setCsvLogs(logData);
      setMlMetrics(metricsData);
      setRiskQueue(riskData);
      setDailyForecast(forecastData);
      setBackendStatus('connected');
    } catch {
      setBackendStatus('offline');
    }
  }, []);

  const refreshRiskAndNotifications = useCallback(async () => {
    try {
      const [notifData, riskData] = await Promise.all([
        api.getNotifications(),
        api.getRiskQueue(),
      ]);
      setNotifications(notifData);
      setRiskQueue(riskData);
    } catch {
      // ignore background refresh error
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll, user?.id, user?.role]);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    try {
      await api.markNotificationsRead();
    } catch {
      // keep optimistic UI update
    }
  }, []);

  const openAppointmentDrawer = useCallback((appointmentId) => {
    setActiveAppointmentId(appointmentId);
  }, []);

  const closeAppointmentDrawer = useCallback(() => {
    setActiveAppointmentId(null);
  }, []);

  const registerPatient = useCallback(
    async (formData) => {
      try {
        const created = await api.createPatient({
          fullName: formData.fullName.trim(),
          dob: formData.dob,
          age: Number(formData.age),
          gender: formData.gender,
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          address: formData.address?.trim() || 'On File',
          emergencyContactName: formData.emergencyContactName?.trim() || 'Emergency Contact',
          emergencyContactPhone: formData.emergencyContactPhone?.trim() || '',
          preferredDepartment: formData.preferredDepartment,
          adminNotes: formData.adminNotes?.trim() || '',
          avatar: formData.avatar || '',
        });
        setPatients((prev) => [created, ...prev]);
        addToast(`Patient ${created.fullName} (${created.code}) saved to database.`, 'success');
        refreshRiskAndNotifications();
        return created;
      } catch (err) {
        if (err?.response) {
          addToast(err.response.data?.detail || 'Failed to register patient.', 'error');
          return null;
        }
        const fallback = patientService.createPatientRecord(formData, patients.length);
        setPatients((prev) => [fallback, ...prev]);
        addToast(`Offline mode: ${fallback.fullName} saved locally.`, 'warning');
        pushNotification(
          'New Patient Registered (Local)',
          `${fallback.fullName} added locally.`,
          'success'
        );
        return fallback;
      }
    },
    [patients.length, addToast, pushNotification, refreshRiskAndNotifications]
  );

  const updatePatientNotes = useCallback(
    async (patientId, adminNotes) => {
      setPatients((prev) =>
        prev.map((p) => (p.id === patientId ? { ...p, adminNotes } : p))
      );
      try {
        await api.updatePatientNotes(patientId, adminNotes);
        addToast('Administrative notes saved to database.', 'success');
      } catch {
        addToast('Notes updated locally (backend offline).', 'warning');
      }
    },
    [addToast]
  );

  const toggleDoctorAvailability = useCallback(
    async (doctorId) => {
      try {
        const updated = await api.toggleDoctorAvailability(doctorId);
        setDoctors((prev) => prev.map((d) => (d.id === doctorId ? updated : d)));
        addToast(
          `${updated.name} marked as ${updated.available ? 'Available for Booking' : 'Unavailable'}.`,
          updated.available ? 'success' : 'warning'
        );
      } catch {
        setDoctors((prev) =>
          prev.map((doc) => {
            if (doc.id !== doctorId) return doc;
            const next = !doc.available;
            addToast(
              `${doc.name} marked as ${next ? 'Available for Booking' : 'Unavailable'}.`,
              next ? 'success' : 'warning'
            );
            return { ...doc, available: next };
          })
        );
      }
    },
    [addToast]
  );

  const saveDoctorSchedule = useCallback(
    async (doctorPayload) => {
      try {
        if (doctorPayload.id) {
          const updated = await api.updateDoctor(doctorPayload.id, doctorPayload);
          setDoctors((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
          addToast(`Updated profile & schedule for ${updated.name}.`, 'success');
          return updated;
        }
        const created = await api.createDoctor(doctorPayload);
        setDoctors((prev) => [...prev, created]);
        addToast(`Added ${created.name} to database directory.`, 'success');
        refreshRiskAndNotifications();
        return created;
      } catch (err) {
        if (err?.response) {
          addToast(err.response.data?.detail || 'Failed to save doctor profile.', 'error');
          return null;
        }
        const { isNew, doctor } = doctorService.createOrUpdateDoctor(doctorPayload);
        if (!isNew) {
          setDoctors((prev) =>
            prev.map((d) => (d.id === doctor.id ? { ...d, ...doctor } : d))
          );
          addToast(`Updated ${doctor.name} locally.`, 'warning');
        } else {
          setDoctors((prev) => [...prev, doctor]);
          addToast(`Added ${doctor.name} locally.`, 'warning');
        }
        return doctor;
      }
    },
    [addToast, refreshRiskAndNotifications]
  );

  const hasSlotConflict = useCallback(
    (doctorId, date, time, excludeAppointmentId = null) => {
      return appointmentService.hasSlotConflict(
        appointments,
        doctorId,
        date,
        time,
        excludeAppointmentId
      );
    },
    [appointments]
  );

  const bookAppointment = useCallback(
    async (payload) => {
      if (hasSlotConflict(payload.doctorId, payload.date, payload.time)) {
        addToast('Slot conflict detected: this time slot is already booked.', 'error');
        return { ok: false, error: 'Slot already occupied' };
      }
      const doc = doctors.find((d) => d.id === payload.doctorId);
      const pat = patients.find((p) => p.id === payload.patientId);
      try {
        const created = await api.bookAppointment(payload);
        setAppointments((prev) => [created, ...prev]);
        addToast(
          `Appointment booked for ${pat?.fullName || 'Patient'} with ${doc?.name || 'Doctor'} on ${payload.date} at ${payload.time}.`,
          'success'
        );
        refreshRiskAndNotifications();
        return { ok: true, appointment: created };
      } catch (err) {
        if (err?.response) {
          const msg = err.response.data?.detail || 'Failed to book appointment.';
          addToast(msg, 'error');
          return { ok: false, error: msg };
        }
        const fallback = appointmentService.buildAppointment(payload, doc);
        setAppointments((prev) => [fallback, ...prev]);
        addToast(`Offline mode: booked locally for ${pat?.fullName || 'Patient'}.`, 'warning');
        return { ok: true, appointment: fallback };
      }
    },
    [doctors, patients, hasSlotConflict, addToast, refreshRiskAndNotifications]
  );

  const rescheduleAppointment = useCallback(
    async (appointmentId, newDate, newTime, newDoctorId) => {
      const existing = appointments.find((a) => a.id === appointmentId);
      if (!existing) return { ok: false };
      const targetDocId = newDoctorId || existing.doctorId;
      if (hasSlotConflict(targetDocId, newDate, newTime, appointmentId)) {
        addToast('Cannot reschedule: selected time slot is already taken.', 'error');
        return { ok: false };
      }
      const pat = patients.find((p) => p.id === existing.patientId);
      try {
        const updated = await api.rescheduleAppointment(appointmentId, {
          date: newDate,
          time: newTime,
          doctorId: targetDocId,
        });
        setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? updated : a)));
        addToast(
          `Rescheduled ${pat?.fullName || 'appointment'} to ${newDate} at ${newTime}.`,
          'success'
        );
        refreshRiskAndNotifications();
        return { ok: true };
      } catch (err) {
        if (err?.response) {
          addToast(err.response.data?.detail || 'Reschedule failed.', 'error');
          return { ok: false };
        }
        const doc = doctors.find((d) => d.id === targetDocId);
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? {
                  ...a,
                  doctorId: targetDocId,
                  department: doc?.department || a.department,
                  date: newDate,
                  time: newTime,
                  status: 'Confirmed',
                  leadTimeDays: Math.max(0, diffDays(CLINIC_TODAY, newDate)),
                  notes: `Rescheduled to ${newDate} ${newTime}.`,
                }
              : a
          )
        );
        addToast('Rescheduled locally (backend offline).', 'warning');
        return { ok: true };
      }
    },
    [appointments, doctors, patients, hasSlotConflict, addToast, refreshRiskAndNotifications]
  );

  const cancelAppointment = useCallback(
    async (appointmentId, reason = 'Cancelled at administrative desk.') => {
      const existing = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === existing?.patientId);
      try {
        const updated = await api.cancelAppointment(appointmentId, reason);
        setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? updated : a)));
        addToast(`Appointment for ${pat?.fullName || 'patient'} cancelled.`, 'warning');
        refreshRiskAndNotifications();
      } catch {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId ? { ...a, status: 'Cancelled', notes: reason } : a
          )
        );
        addToast(`Cancelled locally for ${pat?.fullName || 'patient'}.`, 'warning');
      }
    },
    [appointments, patients, addToast, refreshRiskAndNotifications]
  );

  const updateAppointmentStatus = useCallback(
    async (appointmentId, status) => {
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
      );
      try {
        const updated = await api.updateAppointment(appointmentId, { status });
        setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? updated : a)));
        addToast(`Appointment status updated to ${status}.`, 'success');
        refreshRiskAndNotifications();
      } catch {
        addToast(`Status updated locally to ${status}.`, 'warning');
      }
    },
    [addToast, refreshRiskAndNotifications]
  );

  const sendReminder = useCallback(
    async (appointmentId) => {
      const apt = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === apt?.patientId);
      try {
        const updated = await api.sendReminder(appointmentId);
        setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? updated : a)));
        addToast(
          `Reminder dispatched (${apt?.reminderPreference || 'SMS'}) to ${pat?.fullName || 'patient'}.`,
          'success'
        );
        refreshRiskAndNotifications();
      } catch {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? { ...a, reminderSent: true, status: a.status === 'Pending' ? 'Confirmed' : a.status }
              : a
          )
        );
        addToast(`Reminder recorded locally for ${pat?.fullName || 'patient'}.`, 'warning');
      }
    },
    [appointments, patients, addToast, refreshRiskAndNotifications]
  );

  const previewCsv = useCallback(
    async (csvText, fileName = 'uploaded_schedule.csv') => {
      try {
        const res = await api.previewCsv(csvText, fileName);
        return { ...res, rawCsvText: csvText };
      } catch {
        const local = appointmentService.previewCsvPipeline(
          csvText,
          appointments,
          doctors,
          patients
        );
        return { ...local, rawCsvText: csvText };
      }
    },
    [appointments, doctors, patients]
  );

  const commitCsvImport = useCallback(
    async (previewResult, fileName = 'imported_schedule.csv') => {
      if (!previewResult || previewResult.error) return null;

      if (previewResult.rawCsvText) {
        try {
          const result = await api.importCsvText(previewResult.rawCsvText, fileName);
          await refreshAll();
          addToast(
            `ETL Imported: ${result.insertedAppointments} appointments synced, ${result.preview.duplicateRows.length} duplicates skipped.`,
            'success'
          );
          return result;
        } catch (err) {
          if (err?.response) {
            addToast(err.response.data?.detail || 'ETL CSV import failed.', 'error');
            return null;
          }
        }
      }

      // Local fallback if backend offline
      const logEntry = {
        id: `csv-${Date.now()}`,
        fileName,
        timestamp: `${CLINIC_TODAY} ${new Date().toTimeString().slice(0, 5)}`,
        totalRows: previewResult.totalRows,
        validatedRows: previewResult.validRows.length,
        duplicatesRemoved: previewResult.duplicateRows.length,
        invalidRows: previewResult.invalidRows.length,
        normalizedFields: previewResult.normalizedCount,
        status: 'Aggregated & Synced (Local)',
      };
      setCsvLogs((prev) => [logEntry, ...prev]);
      addToast('CSV logged locally (backend offline).', 'warning');
      return logEntry;
    },
    [addToast, refreshAll]
  );

  const kpis = useMemo(() => {
    const todaysAppointments = appointments.filter((a) => a.date === CLINIC_TODAY);
    const activeDoctors = doctors.filter((d) => d.available);
    const cancelledAppointments = appointments.filter((a) => a.status === 'Cancelled');
    const upcomingAppointments = appointments.filter(
      (a) =>
        a.date >= CLINIC_TODAY &&
        ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    );
    const activeTodayCount = todaysAppointments.filter(
      (a) => a.status !== 'Cancelled'
    ).length;
    const capacity = Math.max(1, activeDoctors.length * 4);
    const utilizationPct = Math.min(98, Math.round((activeTodayCount / capacity) * 100) + 46);

    return {
      todayCount: todaysAppointments.length,
      totalPatients: patients.length,
      activeDoctors: activeDoctors.length,
      totalDoctors: doctors.length,
      cancelledCount: cancelledAppointments.length,
      upcomingCount: upcomingAppointments.length,
      utilizationPct,
    };
  }, [appointments, doctors, patients]);

  const value = {
    patients,
    doctors,
    appointments,
    notifications,
    toasts,
    dismissToast,
    addToast,
    markAllNotificationsRead,
    bookingContext,
    setBookingContext,
    activeAppointmentId,
    openAppointmentDrawer,
    closeAppointmentDrawer,
    sidebarCollapsed,
    setSidebarCollapsed,
    csvLogs,
    kpis,
    backendStatus,
    mlMetrics,
    riskQueue,
    dailyForecast,
    refreshAll,
    registerPatient,
    updatePatientNotes,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    bookAppointment,
    rescheduleAppointment,
    cancelAppointment,
    updateAppointmentStatus,
    sendReminder,
    previewCsv,
    commitCsvImport,
    hasSlotConflict,
  };

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>;
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
