import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'mediflow_access_token';
export const USER_STORAGE_KEY = 'mediflow_auth_user';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Attach JWT access token to every outgoing request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle unauthorized responses cleanly
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      const path = error?.config?.url || '';
      if (!path.includes('/api/auth/login') && !path.includes('/api/auth/register')) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
      }
    }
    return Promise.reject(error);
  }
);

export const api = {
  // Health & Metadata
  health: () => apiClient.get('/api/health').then((r) => r.data),
  meta: () => apiClient.get('/api/meta').then((r) => r.data),

  // Auth
  login: (email, password) =>
    apiClient.post('/api/auth/login', { email, password }).then((r) => r.data),
  register: (payload) =>
    apiClient.post('/api/auth/register', payload).then((r) => r.data),
  me: () => apiClient.get('/api/auth/me').then((r) => r.data),

  // Patients
  getPatients: (params) => apiClient.get('/api/patients', { params }).then((r) => r.data),
  createPatient: (payload) => apiClient.post('/api/patients', payload).then((r) => r.data),
  updatePatient: (id, payload) =>
    apiClient.put(`/api/patients/${id}`, payload).then((r) => r.data),
  updatePatientNotes: (id, adminNotes) =>
    apiClient.patch(`/api/patients/${id}/notes`, { adminNotes }).then((r) => r.data),
  deletePatient: (id) => apiClient.delete(`/api/patients/${id}`).then((r) => r.data),

  // Doctors
  getDoctors: (params) => apiClient.get('/api/doctors', { params }).then((r) => r.data),
  createDoctor: (payload) => apiClient.post('/api/doctors', payload).then((r) => r.data),
  updateDoctor: (id, payload) =>
    apiClient.put(`/api/doctors/${id}`, payload).then((r) => r.data),
  toggleDoctorAvailability: (id) =>
    apiClient.patch(`/api/doctors/${id}/toggle-availability`).then((r) => r.data),

  // Appointments
  getAppointments: (params) =>
    apiClient.get('/api/appointments', { params }).then((r) => r.data),
  bookAppointment: (payload) =>
    apiClient.post('/api/appointments', payload).then((r) => r.data),
  updateAppointment: (id, payload) =>
    apiClient.put(`/api/appointments/${id}`, payload).then((r) => r.data),
  rescheduleAppointment: (id, payload) =>
    apiClient.post(`/api/appointments/${id}/reschedule`, payload).then((r) => r.data),
  cancelAppointment: (id, reason) =>
    apiClient.post(`/api/appointments/${id}/cancel`, { reason }).then((r) => r.data),
  sendReminder: (id) =>
    apiClient.post(`/api/appointments/${id}/reminder`).then((r) => r.data),

  // Analytics & Notifications
  getKpis: () => apiClient.get('/api/analytics/kpis').then((r) => r.data),
  getDailyForecast: (params) =>
    apiClient.get('/api/analytics/daily-forecast', { params }).then((r) => r.data),
  getDepartmentDemand: () =>
    apiClient.get('/api/analytics/department-demand').then((r) => r.data),
  getRiskQueue: () => apiClient.get('/api/analytics/risk-queue').then((r) => r.data),
  getNotifications: () =>
    apiClient.get('/api/analytics/notifications').then((r) => r.data),
  markNotificationsRead: () =>
    apiClient.post('/api/analytics/notifications/mark-read').then((r) => r.data),

  // Machine Learning
  getMlMetrics: () => apiClient.get('/api/ml/metrics').then((r) => r.data),
  predictNoShow: (payload) =>
    apiClient.post('/api/ml/predict-noshow', payload).then((r) => r.data),
  predictDemand: (payload) =>
    apiClient.post('/api/ml/predict-demand', payload).then((r) => r.data),
  getClusters: () => apiClient.get('/api/ml/clusters').then((r) => r.data),
  retrainModels: () => apiClient.post('/api/ml/train').then((r) => r.data),
  getEda: () => apiClient.get('/api/ml/eda').then((r) => r.data),
  runEda: () => apiClient.post('/api/ml/eda/run').then((r) => r.data),

  // Admin Users & RBAC
  getUsers: () => apiClient.get('/api/users').then((r) => r.data),
  updateUserRole: (userId, role) =>
    apiClient.patch(`/api/users/${userId}/role?role=${encodeURIComponent(role)}`).then((r) => r.data),

  // Email & Scheduler
  getEmailStatus: () => apiClient.get('/api/email/status').then((r) => r.data),
  getEmailLogs: () => apiClient.get('/api/email/logs').then((r) => r.data),
  sendTestEmail: (toEmail) =>
    apiClient.post('/api/email/test', { toEmail }).then((r) => r.data),
  runEmailScheduler: () => apiClient.post('/api/email/run-scheduler').then((r) => r.data),

  // Generative AI
  aiChat: (message, promptMode = 'context-based') =>
    apiClient.post('/api/ai/chat', { message, promptMode }).then((r) => r.data),
  getFaqs: () => apiClient.get('/api/ai/faqs').then((r) => r.data),

  // Data Engineering / ETL
  previewCsv: (csvText, fileName = 'uploaded_schedule.csv') =>
    apiClient.post('/api/data/preview-csv', { csvText, fileName }).then((r) => r.data),
  importCsvText: (csvText, fileName = 'uploaded_schedule.csv') =>
    apiClient.post('/api/data/import-csv-text', { csvText, fileName }).then((r) => r.data),
  uploadCsvFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post('/api/data/upload-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  getCsvLogs: () => apiClient.get('/api/data/logs').then((r) => r.data),

  // Reports
  generateReport: (params) =>
    apiClient.get('/api/reports/generate', { params }).then((r) => r.data),
  getExportCsvUrl: (params) => {
    const qs = new URLSearchParams(params).toString();
    return `${API_BASE_URL}/api/reports/export-csv?${qs}`;
  },
  getExportPdfUrl: (params) => {
    const qs = new URLSearchParams(params).toString();
    return `${API_BASE_URL}/api/reports/export-pdf?${qs}`;
  },
};

