import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import {
  CLINIC_POLICY_FAQS,
  CLINIC_TODAY,
  STANDARD_TIME_SLOTS,
} from '../data/mockClinicData';
import { addDaysToDate, formatTime12h } from '../utils/clinicHelpers';
import { api } from '../services/api';
import {
  sendAppointmentMessage,
  askClinicFAQ,
} from '../services/genAIService';

const SUGGESTED_PROMPTS = [
  'Show available appointments tomorrow',
  'How can I reschedule an appointment?',
  'Which doctors are available today?',
  "Show today's cancelled appointments",
  'What are the clinic timings?',
  'Explain the cancellation policy',
];

const CLINICAL_KEYWORDS = [
  'diagnos',
  'prescrib',
  'prescription',
  'medication',
  'dosage',
  'symptom',
  'disease',
  'treat',
  'antibiotic',
  'chest pain',
  'fever',
  'blood test result',
];

export default function AIAssistant() {
  const navigate = useNavigate();
  const {
    doctors,
    appointments,
    patients,
    backendStatus,
    hasSlotConflict,
    setBookingContext,
    openAppointmentDrawer,
  } = useClinic();

  const [promptMode, setPromptMode] = useState('context-based');

  const [threads, setThreads] = useState([
    {
      id: 'thread-1',
      title: 'Daily Operations & Policy',
      updatedAt: 'Today',
      messages: [
        {
          id: 'init-1',
          role: 'assistant',
          title: 'MediFlow AI Administrative Copilot',
          sourceType: 'Local Clinic State • Demo Mode',
          text: `Hello! I can query live local clinic schedules for ${CLINIC_TODAY} and tomorrow, check doctor availability, surface cancelled appointments, and explain approved clinic policies.`,
          slots: [],
        },
      ],
    },
  ]);

  const [activeThreadId, setActiveThreadId] = useState('thread-1');
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef(null);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0];

  const generateResponse = (queryText) => {
    const q = queryText.toLowerCase();

    if (CLINICAL_KEYWORDS.some((kw) => q.includes(kw))) {
      return {
        title: 'Governance Boundary Notice',
        sourceType: 'Approved Policy Guardrail',
        text: 'MediFlow AI is strictly an operational and administrative scheduling system. I cannot provide medical diagnoses, disease predictions, treatment recommendations, or prescription guidance. Please direct clinical questions to licensed healthcare personnel.',
        slots: [],
      };
    }

    if (q.includes('tomorrow') || q.includes('available appointment') || q.includes('open slot')) {
      const tomorrow = addDaysToDate(CLINIC_TODAY, 1);
      const availDocs = doctors.filter((d) => d.available).slice(0, 2);
      const slots = [];
      availDocs.forEach((doc) => {
        const open = STANDARD_TIME_SLOTS.filter(
          (slot) => !hasSlotConflict(doc.id, tomorrow, slot)
        ).slice(0, 3);
        open.forEach((slot) => {
          slots.push({
            time: slot,
            date: tomorrow,
            doctorId: doc.id,
            doctorName: doc.name,
            department: doc.department,
          });
        });
      });

      return {
        title: `Open Slots Tomorrow (${tomorrow})`,
        sourceType: 'Local Clinic State',
        text: `Found ${slots.length} sample open slots tomorrow across ${availDocs
          .map((d) => d.name)
          .join(' and ')}. Select any slot pill below to launch the guided booking wizard:`,
        slots,
      };
    }

    if (q.includes('which doctor') || q.includes('doctors are available')) {
      const avail = doctors.filter((d) => d.available);
      const unavail = doctors.filter((d) => !d.available);
      return {
        title: `Active Doctor Availability (${avail.length}/${doctors.length} Available)`,
        sourceType: 'Local Clinic State',
        text: `Available today: ${avail
          .map((d) => `${d.name} (${d.department}, ${d.room})`)
          .join('; ')}.${
          unavail.length > 0
            ? ` Currently unavailable: ${unavail.map((d) => d.name).join(', ')}.`
            : ''
        }`,
        actionLabel: 'Open Doctors Directory',
        onAction: () => navigate('/doctors'),
      };
    }

    if (q.includes('cancel') && (q.includes('today') || q.includes('show'))) {
      const cancelledToday = appointments.filter(
        (a) => a.date === CLINIC_TODAY && a.status === 'Cancelled'
      );
      if (cancelledToday.length === 0) {
        return {
          title: `Today's Cancelled Appointments (${CLINIC_TODAY})`,
          sourceType: 'Local Clinic State',
          text: 'There are currently 0 cancelled appointments recorded for today.',
        };
      }
      const first = cancelledToday[0];
      const pat = patients.find((p) => p.id === first.patientId);
      const doc = doctors.find((d) => d.id === first.doctorId);
      return {
        title: `Today's Cancelled Appointments (${cancelledToday.length})`,
        sourceType: 'Local Clinic State',
        text: `${cancelledToday.length} cancelled appointment today: ${pat?.fullName} with ${doc?.name} at ${formatTime12h(
          first.time
        )} (${first.department}).`,
        actionLabel: 'Inspect Appointment Drawer',
        onAction: () => openAppointmentDrawer(first.id),
      };
    }

    if (q.includes('reschedule')) {
      return {
        title: 'Rescheduling Workflow',
        sourceType: 'Approved Clinic Policy',
        text: 'To reschedule: (1) Click any booked appointment on the Calendar, Overview queue, or History ledger to open the Appointment Detail Drawer, (2) Click "Reschedule", and (3) Pick a new date and open teal slot in the guided wizard. Conflict detection prevents double-booking automatically.',
        actionLabel: 'Open Appointment Calendar',
        onAction: () => navigate('/calendar'),
      };
    }

    if (q.includes('timing') || q.includes('hour')) {
      const faq = CLINIC_POLICY_FAQS.find((f) => f.id === 'faq-timings');
      return {
        title: faq.title,
        sourceType: 'Approved Clinic Policy',
        text: faq.answer,
      };
    }

    if (q.includes('policy') || q.includes('cancellation')) {
      const faq = CLINIC_POLICY_FAQS.find((f) => f.id === 'faq-cancellation');
      return {
        title: faq.title,
        sourceType: 'Approved Clinic Policy',
        text: faq.answer,
      };
    }

    const fallbackFaq = CLINIC_POLICY_FAQS[3];
    return {
      title: fallbackFaq.title,
      sourceType: 'Approved Clinic Policy',
      text: fallbackFaq.answer,
    };
  };

const generateAIResponse = async (queryText) => {
  if (/^faq\s*:/i.test(queryText)) {
    const response = await askClinicFAQ(
      queryText.replace(/^faq\s*:\s*/i, '')
    );

    return {
      title: 'Administrative FAQ Assistant',
      sourceType: response.grounded
        ? 'Clinic Policy'
        : 'Unavailable',
      text: response.answer,
      sources: response.sources || [],
      slots: [],
    };
  }

  const response = await sendAppointmentMessage(
    queryText,
    {
      doctors,
      appointments,
      today: CLINIC_TODAY,
      standardTimeSlots: STANDARD_TIME_SLOTS,
    }
  );

  const actions = {
    book_appointment: () => navigate('/book'),
    view_appointments: () => navigate('/calendar'),
    view_doctors: () => navigate('/doctors'),
  };

  return {
    ...response,
    onAction: actions[response.action],
  };
};

const handleSend = async (overrideText) => {
    const text = (overrideText ?? input).trim();
    if (!text || isTyping) return;

    const targetId = activeThreadId;
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? {
              ...t,
              title: t.messages.length <= 1 ? text.slice(0, 32) : t.title,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!overrideText) setInput('');
    setIsTyping(true);
    let reply;

    try {
      reply = await generateAIResponse(text);
    } catch (error) {
      reply = {
        title: 'AI Service Unavailable',
        sourceType: 'Unavailable',
        text: error.message || 'Please try again.',
        slots: [],
      };
    }

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? {
              ...t,
              messages: [
                ...t.messages,
                { id: `a-${Date.now()}`, role: 'assistant', ...reply },
              ],
            }
          : t
      )
    );

    setIsTyping(false);
    setTimeout(
      () => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }),
      50
    );
  };

  const createNewConversation = () => {
    const newId = `thread-${Date.now()}`;
    setThreads((prev) => [
      {
        id: newId,
        title: 'New Inquiry',
        updatedAt: 'Just now',
        messages: [
          {
            id: `init-${Date.now()}`,
            role: 'assistant',
            title: 'MediFlow AI Administrative Copilot',
            sourceType: 'Local Clinic State • Demo Mode',
            text: 'Ready to assist with appointment availability, rescheduling workflows, and clinic administrative policy.',
          },
        ],
      },
      ...prev,
    ]);
    setActiveThreadId(newId);
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Governance Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base font-bold text-[#172B3A]">
                MediFlow AI Administrative Assistant
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] text-[10px] font-semibold border border-indigo-200">
                <Sparkles className="w-3 h-3" />
                {backendStatus === 'connected'
                  ? 'FastAPI Backend • DB & Policy Grounded'
                  : 'Local State & Policy Grounded (Fallback)'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
              Operational &amp; Administrative Support Only — Non-Clinical System.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={promptMode}
            onChange={(e) => setPromptMode(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
            title="Prompt Engineering Strategy"
          >
            <option value="context-based">Context-Based Prompt</option>
            <option value="role-based">Role-Based Prompt</option>
            <option value="few-shot">Few-Shot Prompt</option>
            <option value="zero-shot">Zero-Shot Prompt</option>
          </select>
          <button
            type="button"
            onClick={createNewConversation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] hover:bg-white text-xs font-semibold text-[#172B3A] shrink-0"
          >
            <MessageSquarePlus className="w-4 h-4 text-[#6366F1]" />
            New Chat
          </button>
        </div>
      </div>

      {/* Main Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Conversation History Panel */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-3 space-y-2 h-fit">
          <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Conversation History
          </p>
          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveThreadId(t.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-colors ${
                t.id === activeThreadId
                  ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200/70'
                  : 'text-[#64748B] hover:bg-[#F7FAFA] hover:text-[#172B3A]'
              }`}
            >
              <p className="truncate">{t.title}</p>
              <p className="text-[10px] opacity-70 mt-0.5">{t.updatedAt}</p>
            </button>
          ))}
        </div>

        {/* Active Conversation Panel */}
        <div className="lg:col-span-9 bg-white rounded-xl border border-[#E2E8F0] shadow-card flex flex-col h-[560px] overflow-hidden">
          {/* Suggested Prompts */}
          <div className="px-4 py-3 bg-[#F7FAFA] border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] shrink-0">
              Prompts:
            </span>
            {SUGGESTED_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleSend(chip)}
                className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] hover:border-[#6366F1] hover:text-[#6366F1] text-xs font-medium text-[#172B3A] transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {activeThread.messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex items-start justify-end gap-2.5">
                    <div className="max-w-[78%] rounded-2xl rounded-tr-sm bg-[#0D9488] text-white px-4 py-2.5 text-xs sm:text-sm shadow-sm">
                      {msg.text.replace(/\*\*/g, '')}
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#CCFBF1] text-[#115E59] flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-[#6366F1] border border-indigo-200 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#F7FAFA] border border-[#E2E8F0] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs font-bold text-[#172B3A]">{msg.title}</p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200/80 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        {msg.sourceType || 'General Guidance'}
                      </span>
                    </div>

                    <p className="text-xs text-[#172B3A] leading-relaxed">{msg.text}</p>

                    {msg.slots && msg.slots.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-2">
                        {msg.slots.map((s) => (
                          <button
                            key={`${s.doctorId}-${s.date}-${s.time}`}
                            type="button"
                            onClick={() => {
                              setBookingContext({
                                mode: 'book',
                                doctorId: s.doctorId,
                                department: s.department,
                                date: s.date,
                                time: s.time,
                              });
                              navigate('/book');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white border border-[#0D9488] text-[#0D9488] hover:bg-[#0D9488] hover:text-white text-[11px] font-semibold tabular-nums transition-colors"
                          >
                            {formatTime12h(s.time)} • {s.doctorName.replace('Dr. ', 'Dr. ')}
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.actionLabel && msg.onAction && (
                      <button
                        type="button"
                        onClick={msg.onAction}
                        className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
                      >
                        {msg.actionLabel} →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-[#6366F1] border border-indigo-200 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#6366F1] animate-bounce" />
                  <span className="w-2 h-2 rounded-full bg-[#6366F1] animate-bounce [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-[#6366F1] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-4 border-t border-[#E2E8F0] bg-[#F7FAFA] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about available appointments, doctors, rescheduling, or clinic policies..."
              className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] bg-white focus:outline-none focus:border-[#6366F1]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold shadow-sm"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
