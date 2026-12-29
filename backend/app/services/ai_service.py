"""
Generative AI Service for MediFlow AI:
1. Appointment Assistant (live DB-grounded scheduling queries)
2. Administrative FAQ Assistant (approved clinic policies only)
3. Operational Report Narrative Generator

Demonstrates all 4 prompt engineering strategies:
- zero-shot
- few-shot
- role-based
- context-based

Strictly enforces non-clinical safety guardrails (never diagnoses or prescribes).
Uses Gemini / Groq API when configured via environment variables, and falls back
gracefully to deterministic database-grounded responses when no API key is set.
"""
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import Appointment, Doctor, Patient
from app.database.seed import CLINIC_POLICY_FAQS, STANDARD_TIME_SLOTS
from app.utils.serializers import add_days, format_time_12h

CLINICAL_KEYWORDS = (
    "diagnos", "prescrib", "prescription", "medication", "dosage",
    "symptom", "disease", "treat ", "treatment", "antibiotic",
    "chest pain", "fever", "blood test result", "drug ", "cure ",
)


def _build_prompt(query: str, context_text: str, prompt_mode: str) -> str:
    if prompt_mode == "zero-shot":
        return f"Answer this healthcare clinic administrative question using only the provided data:\n{query}\n\nData:\n{context_text}"
    if prompt_mode == "few-shot":
        return (
            "Example Q: What are the clinic timings?\n"
            "Example A: Mon–Fri 09:00–17:30, Sat 09:00–14:00 (select desks).\n"
            "Example Q: Can you diagnose my fever?\n"
            "Example A: I cannot provide medical diagnoses; please consult a licensed clinician.\n\n"
            f"Clinic Data:\n{context_text}\n\nQ: {query}\nA:"
        )
    if prompt_mode == "role-based":
        return (
            "Role: You are MediFlow AI, a strictly non-clinical hospital operations and scheduling assistant.\n"
            "Rules: Never diagnose or prescribe. Only cite numbers present in the clinic context.\n\n"
            f"Clinic Context:\n{context_text}\n\nUser Question: {query}"
        )
    # context-based (default)
    return (
        "Role: MediFlow AI Operational Copilot\n"
        f"Context Date: {settings.today}\n"
        f"Approved Data & Policies:\n{context_text}\n\n"
        f"Task: Answer accurately, concisely, and strictly administratively.\n"
        f"Question: {query}\n"
        "Output: Provide a clear, grounded answer with bullet points where helpful."
    )


def _call_optional_llm(prompt: str) -> tuple[str | None, str]:
    """Call Gemini or Groq if API key is configured; otherwise return (None, 'grounded-local')."""
    if settings.gemini_api_key:
        try:
            import google.generativeai as genai

            genai.configure(api_key=settings.gemini_api_key)
            model = genai.GenerativeModel(settings.llm_model)
            resp = model.generate_content(prompt)
            if resp and resp.text:
                return resp.text.strip(), f"gemini:{settings.llm_model}"
        except Exception:
            pass

    if settings.groq_api_key:
        try:
            from groq import Groq

            client = Groq(api_key=settings.groq_api_key)
            completion = client.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                max_tokens=450,
            )
            text = completion.choices[0].message.content
            if text:
                return text.strip(), "groq:llama-3.1-8b-instant"
        except Exception:
            pass

    return None, "grounded-local-engine"


def _gather_clinic_context(db: Session) -> dict:
    today = settings.today
    tomorrow = add_days(today, 1)
    doctors = db.query(Doctor).all()
    appointments = db.query(Appointment).all()
    patients = {p.id: p for p in db.query(Patient).all()}

    booked_tomorrow = {
        (a.doctor_id, a.time) for a in appointments
        if a.date == tomorrow and a.status in ("Booked", "Confirmed", "Pending")
    }
    avail_docs = [d for d in doctors if d.available]
    unavail_docs = [d for d in doctors if not d.available]
    cancelled_today = [a for a in appointments if a.date == today and a.status == "Cancelled"]
    today_appts = [a for a in appointments if a.date == today]

    slots = []
    for doc in avail_docs[:2]:
        open_times = [t for t in STANDARD_TIME_SLOTS if (doc.id, t) not in booked_tomorrow][:3]
        for t in open_times:
            slots.append({
                "time": t,
                "date": tomorrow,
                "doctorId": doc.id,
                "doctorName": doc.name,
                "department": doc.department,
            })

    summary_text = (
        f"Today: {today} | Total appointments today: {len(today_appts)} | "
        f"Cancelled today: {len(cancelled_today)} | Total patients: {len(patients)}\n"
        f"Available doctors ({len(avail_docs)}/{len(doctors)}): "
        + ", ".join(f"{d.name} ({d.department}, {d.room})" for d in avail_docs)
        + f"\nUnavailable: {', '.join(d.name for d in unavail_docs) or 'None'}\n"
        + "Clinic FAQs:\n"
        + "\n".join(f"- {f['title']}: {f['answer']}" for f in CLINIC_POLICY_FAQS)
    )
    return {
        "today": today,
        "tomorrow": tomorrow,
        "doctors": doctors,
        "availDocs": avail_docs,
        "unavailDocs": unavail_docs,
        "cancelledToday": cancelled_today,
        "patients": patients,
        "slots": slots,
        "summaryText": summary_text,
    }


def chat_assistant(message: str, prompt_mode: str, db: Session) -> dict:
    q = message.lower().strip()

    # Strict Responsible AI Guardrail
    if any(kw in q for kw in CLINICAL_KEYWORDS):
        return {
            "title": "Governance Boundary Notice",
            "sourceType": "Approved Policy Guardrail",
            "promptMode": prompt_mode,
            "engine": "safety-guardrail",
            "text": (
                "MediFlow AI is strictly an operational and administrative scheduling system. "
                "I cannot provide medical diagnoses, disease predictions, treatment recommendations, "
                "or prescription guidance. Please direct clinical questions to licensed healthcare personnel."
            ),
            "slots": [],
        }

    ctx = _gather_clinic_context(db)
    prompt = _build_prompt(message, ctx["summaryText"], prompt_mode)
    llm_text, engine = _call_optional_llm(prompt)

    # Return grounded LLM answer when API key is configured
    if llm_text:
        return {
            "title": "MediFlow AI Administrative Copilot",
            "sourceType": "Grounded in Live DB & Approved Clinic Policy",
            "promptMode": prompt_mode,
            "engine": engine,
            "text": llm_text,
            "slots": ctx["slots"] if ("slot" in q or "tomorrow" in q or "available appointment" in q) else [],
        }

    # Deterministic DB-grounded fallback engine (works offline with zero hallucinations)
    if "tomorrow" in q or "available appointment" in q or "open slot" in q:
        doc_names = " and ".join(d.name for d in ctx["availDocs"][:2])
        return {
            "title": f"Open Slots Tomorrow ({ctx['tomorrow']})",
            "sourceType": "Live SQL Database",
            "promptMode": prompt_mode,
            "engine": engine,
            "text": (
                f"Found {len(ctx['slots'])} open operational slots tomorrow across {doc_names}. "
                "Select any slot to proceed with booking."
            ),
            "slots": ctx["slots"],
        }

    if "which doctor" in q or "doctors are available" in q or "doctor availability" in q:
        avail_str = "; ".join(f"{d.name} ({d.department}, {d.room})" for d in ctx["availDocs"])
        unavail_str = ", ".join(d.name for d in ctx["unavailDocs"])
        return {
            "title": f"Active Doctor Availability ({len(ctx['availDocs'])}/{len(ctx['doctors'])} Available)",
            "sourceType": "Live SQL Database",
            "promptMode": prompt_mode,
            "engine": engine,
            "text": f"Available today: {avail_str}." + (f" Unavailable: {unavail_str}." if unavail_str else ""),
            "slots": [],
        }

    if "cancel" in q and ("today" in q or "show" in q):
        if not ctx["cancelledToday"]:
            return {
                "title": f"Today's Cancelled Appointments ({ctx['today']})",
                "sourceType": "Live SQL Database",
                "promptMode": prompt_mode,
                "engine": engine,
                "text": "There are currently 0 cancelled appointments recorded for today.",
                "slots": [],
            }
        details = []
        for a in ctx["cancelledToday"]:
            p = ctx["patients"].get(a.patient_id)
            doc = next((d for d in ctx["doctors"] if d.id == a.doctor_id), None)
            details.append(f"{p.full_name if p else a.patient_id} with {doc.name if doc else a.doctor_id} at {format_time_12h(a.time)} ({a.department})")
        return {
            "title": f"Today's Cancelled Appointments ({len(ctx['cancelledToday'])})",
            "sourceType": "Live SQL Database",
            "promptMode": prompt_mode,
            "engine": engine,
            "text": f"{len(ctx['cancelledToday'])} cancelled appointment(s) today: " + "; ".join(details) + ".",
            "slots": [],
        }

    if "reschedule" in q:
        return {
            "title": "Rescheduling Workflow",
            "sourceType": "Approved Clinic Policy",
            "promptMode": prompt_mode,
            "engine": engine,
            "text": (
                "To reschedule: open the appointment details, select Reschedule, and choose a new "
                "date and open slot. Automated conflict detection prevents double-booking."
            ),
            "slots": [],
        }

    if "timing" in q or "hour" in q:
        faq = CLINIC_POLICY_FAQS[0]
        return {"title": faq["title"], "sourceType": "Approved Clinic Policy", "promptMode": prompt_mode, "engine": engine, "text": faq["answer"], "slots": []}

    if "policy" in q or "cancellation" in q:
        faq = CLINIC_POLICY_FAQS[2]
        return {"title": faq["title"], "sourceType": "Approved Clinic Policy", "promptMode": prompt_mode, "engine": engine, "text": faq["answer"], "slots": []}

    faq = CLINIC_POLICY_FAQS[3]
    return {"title": faq["title"], "sourceType": "Approved Clinic Policy", "promptMode": prompt_mode, "engine": engine, "text": faq["answer"], "slots": []}


def generate_report_narrative(summary_stats: dict, title: str) -> dict:
    """Generate a structured AI operational summary from computed SQL report metrics."""
    prompt = (
        "Role: Healthcare Operations Analyst\n"
        f"Report: {title}\n"
        f"Stats: {summary_stats}\n"
        "Task: Write a concise 3-bullet operational summary and 2 scheduling recommendations. "
        "Do NOT include clinical advice or invent numbers."
    )
    llm_text, engine = _call_optional_llm(prompt)
    if llm_text:
        return {"narrative": llm_text, "engine": engine}

    total = summary_stats.get("total", 0)
    completed = summary_stats.get("completed", 0)
    cancelled = summary_stats.get("cancelled", 0)
    rate = round(((total - cancelled) / total) * 100, 1) if total > 0 else 100.0
    narrative = (
        f"Executive Summary: {title} covers {total} scheduled appointment(s) with "
        f"{completed} completed and {cancelled} cancelled/missed ({rate}% fulfillment rate).\n\n"
        "Key Recommendations:\n"
        "1. Dispatch SMS/Email reminders 24–48 hours prior to late-afternoon (15:30–17:30) and long-lead (>7 days) slots.\n"
        "2. Backfill same-day cancellations with Short-Lead Walk-In requests to maximize active doctor capacity."
    )
    return {"narrative": narrative, "engine": "grounded-local-engine"}

