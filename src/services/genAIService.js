
import axios from "axios";

const AI_BASE_URL =
  import.meta.env.VITE_GENAI_API_URL ||
  "http://127.0.0.1:8001/api/ai";

const aiClient = axios.create({
  baseURL: AI_BASE_URL,
  timeout: 300000,
  headers: {
    "Content-Type": "application/json",
  },
});

function buildClinicData({
  doctors = [],
  appointments = [],
  today,
  standardTimeSlots,
} = {}) {
  return {
    today,
    doctors: doctors.map((doctor) => ({
      id: doctor.id,
      name: doctor.name,
      department: doctor.department,
      available: doctor.available,
      workingDays: doctor.workingDays || [],
      shiftStart: doctor.shiftStart,
      shiftEnd: doctor.shiftEnd,
      dailyCapacity: doctor.dailyCapacity,
      room: doctor.room,
    })),
    appointments: appointments.map((appointment) => ({
      id: appointment.id,
      doctorId: appointment.doctorId,
      department: appointment.department,
      date: appointment.date,
      time: appointment.time,
      status: appointment.status,
    })),
    ...(standardTimeSlots
      ? { standardTimeSlots }
      : {}),
  };
}

function handleApiError(error) {
  if (error.code === "ECONNABORTED") {
    return new Error(
      "The AI request timed out. Please try again."
    );
  }

  const detail = error.response?.data?.detail;

  if (typeof detail === "string") {
    return new Error(detail);
  }

  if (Array.isArray(detail)) {
    return new Error(
      "Invalid request data. Please check the inputs."
    );
  }

  if (!error.response) {
    return new Error(
      "Unable to connect to the AI service. " +
      "Please ensure the GenAI server is running."
    );
  }

  return new Error(
    "The AI service could not process your request."
  );
}

export async function checkAIHealth() {
  try {
    const response = await aiClient.get("/health");
    return response.data;
  } catch (error) {
    throw handleApiError(error);
  }
}

export async function sendAppointmentMessage(
  message,
  clinicData
) {
  try {
    const response = await aiClient.post("/chat", {
      message: message.trim(),
      clinicData: buildClinicData(clinicData),
    });

    return response.data;
  } catch (error) {
    throw handleApiError(error);
  }
}

export async function askClinicFAQ(question) {
  try {
    const response = await aiClient.post("/faq", {
      question: question.trim(),
    });

    return response.data;
  } catch (error) {
    throw handleApiError(error);
  }
}

export async function generateAIReport({
  reportType,
  fromDate,
  toDate,
  filterEntity = "All",
  clinicData,
}) {
  try {
    const response = await aiClient.post("/reports", {
      reportType,
      fromDate: fromDate || null,
      toDate: toDate || null,
      filterEntity,
      clinicData: buildClinicData(clinicData),
    });

    return response.data;
  } catch (error) {
    throw handleApiError(error);
  }
}
