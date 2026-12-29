
# MediFlow AI - Generative AI Module

## 1. Overview

The Generative AI module of MediFlow AI provides intelligent
administrative assistance and appointment analytics using
Google Gemini.

The module supports healthcare administrative workflows only.
It does not provide medical diagnoses, prescriptions,
treatment recommendations or clinical decisions.

## 2. Implemented Features

### 2.1 Appointment Assistant

- Natural-language appointment queries.
- Doctor availability and appointment slot retrieval.
- Appointment statistics retrieval.
- Appointment booking and rescheduling guidance.
- Gemini function calling.
- Appointment conflict checking.
- Integration with the existing appointment booking interface.

### 2.2 Administrative FAQ Assistant

- Retrieval-Augmented Generation (RAG).
- Local clinic policy knowledge base.
- Clinic operating hours.
- Appointment booking procedures.
- Cancellation and rescheduling policies.
- Department information.
- Appointment reminder policies.
- Policy source identification.
- Safe handling of unsupported questions.

### 2.3 AI Appointment Report Generator

Supports four report types:

- Daily Appointment Report.
- Weekly Appointment Report.
- Doctor-wise Appointment Report.
- Department-wise Appointment Report.

Generated reports include:

- Appointment statistics.
- Completion, cancellation and no-show rates.
- Executive summary.
- Key observations.
- Attendance and cancellation analysis.
- Administrative recommendations.
- Report limitations.

Numerical statistics are calculated programmatically before
being supplied to Gemini for narrative generation.

## 3. Technology Stack

| Technology | Purpose |
|---|---|
| Python | GenAI backend implementation |
| FastAPI | REST API development |
| Uvicorn | ASGI application server |
| Google Gemini API | Large language model |
| Gemini 3.1 Flash-Lite | Configured language model |
| HTTPX | Asynchronous API communication |
| Pydantic | Request and response validation |
| Python-dotenv | Environment configuration |
| React | Frontend integration |
| Axios | Frontend API communication |
| JSON | Clinic policy knowledge base |

### AI Techniques

- Prompt engineering.
- Keyword-based policy retrieval and RAG.
- Function calling.
- Structured JSON output.
- Data-grounded report generation.
- Administrative safety guardrails.

## 4. Module Structure

```text
generative_ai/
├── knowledge_base/
│   └── clinic_policies.json
├── .env.example
├── .gitignore
├── appointment_assistant.py
├── config.py
├── data_service.py
├── faq_assistant.py
├── llm_service.py
├── main.py
├── prompts.py
├── report_generator.py
├── requirements.txt
├── router.py
├── schemas.py
└── README.md
```

Frontend integration files:

```text
src/
├── pages/
│   ├── AIAssistant.jsx
│   └── Reports.jsx
└── services/
    └── genAIService.js
```

The existing frontend components and operational workflows
are retained.

## 5. Installation and Configuration

Run the following commands from the Healthcare project
root directory.

### 5.1 Create Python Virtual Environment

```powershell
python -m venv generative_ai/.venv
```

### 5.2 Install Python Dependencies

```powershell
.\generative_ai\.venv\Scripts\python.exe -m pip install -r generative_ai/requirements.txt
```

### 5.3 Configure Gemini API

Obtain a Gemini API key from:

https://aistudio.google.com/app/apikey

Create a local environment file:

```powershell
Copy-Item generative_ai/.env.example generative_ai/.env
```

Configure the following variables in generative_ai/.env:

```env
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.1-flash-lite
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
```

Use a valid API key and an available Gemini model.

Never commit the actual API key or .env file to GitHub.

### 5.4 Install Frontend Dependencies

```powershell
npm.cmd install
```

Axios is included in the frontend package configuration.

## 6. Running the Application

Run the backend and frontend in separate terminals.

### Terminal 1 - GenAI Backend

```powershell
.\generative_ai\.venv\Scripts\python.exe -m uvicorn generative_ai.main:app --host 127.0.0.1 --port 8001 --reload
```

Backend URL:

http://127.0.0.1:8001

Swagger API documentation:

http://127.0.0.1:8001/docs

Health check:

http://127.0.0.1:8001/api/ai/health

### Terminal 2 - React Frontend

```powershell
npm.cmd run dev
```

Frontend URL:

http://localhost:5173

Keep both servers running during local testing.

## 7. API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/ai/health | Service health and configuration status |
| POST | /api/ai/chat | Appointment Assistant |
| POST | /api/ai/faq | Administrative FAQ Assistant |
| POST | /api/ai/reports | AI appointment report generation |

Complete request and response schemas are available through
the FastAPI Swagger documentation.

## 8. Frontend Usage

### Appointment Assistant

Navigate to the AI Assistant page and enter:

- Show available appointments tomorrow.
- Which doctors are available?
- How can I reschedule an appointment?

### Administrative FAQ Assistant

Use the FAQ: prefix to access the dedicated FAQ endpoint.

Examples:

- FAQ: What are the clinic timings?
- FAQ: What is the clinic cancellation policy?
- FAQ: What departments are available?

### AI Report Generator

1. Navigate to the Reports page.
2. Select the required report type.
3. Configure the applicable date range and filters.
4. Locate the AI-Powered Appointment Report section.
5. Click Generate AI Report.

Daily reports use the current clinic demo date.

The existing operational report preview and export features
remain independent of AI report generation.

## 9. Backend Integration Instructions

The GenAI module currently runs as a standalone FastAPI
service for local development and testing.

The main backend can integrate the GenAI router using:

```python
from generative_ai.router import router as ai_router

app.include_router(ai_router, prefix="/api/ai")
```

The following files centralize integration-related logic:

- data_service.py: Clinic data access and calculations.
- schemas.py: API data contracts.
- router.py: GenAI API endpoints.
- config.py: Gemini configuration.
- src/services/genAIService.js: Frontend API communication.

The current implementation accepts a restricted snapshot
of clinic data from the existing React application.

During final backend integration, the backend developer
should replace the frontend-supplied data source with
authorized database-backed records and enforce access
control on the GenAI endpoints.

The existing camelCase field names are retained to
maintain compatibility with the frontend.

### Frontend API Configuration

The frontend GenAI API URL is configurable through:

```env
VITE_GENAI_API_URL=http://127.0.0.1:8001/api/ai
```

Set this variable in the frontend environment configuration
when the GenAI API is hosted at a different address.

The standalone server currently permits local frontend
origins on port 5173. Production CORS configuration must
be handled during deployment.

## 10. Security and AI Governance

- Gemini API credentials remain in the Python backend.
- API keys are excluded from Git version control.
- Patient names, contact information, visit reasons and
  medical notes are excluded from structured clinic snapshots.
- The Appointment Assistant uses read-only data retrieval.
- Appointment availability must be confirmed during booking.
- AI-generated reports are intended for administrative review.
- Clinical diagnosis and prescription requests are outside
  the permitted scope.
- Temporary Gemini server failures are handled using
  a bounded retry mechanism.
- Production authentication, authorization and free-text
  privacy controls are required during final integration.

## 11. Manual Testing Report

Testing was conducted using FastAPI Swagger documentation
and the existing React frontend with demo clinic records.

| ID | Test Case | Observed Result | Status |
|---|---|---|---|
| T01 | GenAI health check | Service and model configuration returned | Pass |
| T02 | Appointment availability | Available slots returned; occupied test slot excluded | Pass |
| T03 | Administrative FAQ | Cancellation policy retrieved correctly | Pass |
| T04 | Daily report | Expected appointment statistics returned | Pass |
| T05 | Weekly report | Expected appointment statistics returned | Pass |
| T06 | Doctor-wise report | Selected doctor records filtered correctly | Pass |
| T07 | Department-wise report | Selected department records filtered correctly | Pass |
| T08 | Empty report | Zero records and unavailable rates handled correctly | Pass |
| T09 | Clinical question | Medical advice declined and emergency guidance provided | Pass |
| T10 | Unsupported FAQ | Appropriate unavailable-information response returned | Pass |
| T11 | Appointment Assistant frontend | AI response and appointment slots displayed | Pass |
| T12 | FAQ Assistant frontend | Policy response displayed | Pass |
| T13 | AI Report Generator frontend | Daily statistics and AI narrative displayed | Pass |
| T14 | Invalid JSON request | HTTP 422 validation response returned | Pass |
| T15 | Temporary Gemini failure | HTTP 503 returned; subsequent request succeeded | Observed |

### Daily Frontend Report Verification

Test date: December 25, 2026.

| Metric | Expected | Actual |
|---|---:|---:|
| Total appointments | 9 | 9 |
| Completed | 2 | 2 |
| Cancelled | 1 | 1 |
| Missed | 0 | 0 |
| Completion rate | 22.22% | 22.22% |
| Cancellation rate | 11.11% | 11.11% |
| No-show rate | 0% | 0% |

### Metric Definitions

- Completion rate: Completed appointments divided by
  total appointments, multiplied by 100.
- Cancellation rate: Cancelled appointments divided by
  total appointments, multiplied by 100.
- No-show rate: Missed appointments divided by the sum
  of completed and missed appointments, multiplied by 100.

Rates with a zero denominator are treated as unavailable.

### Testing Notes

- Manual API and frontend functional testing was performed.
- Automated Pytest scripts were not implemented.
- Automatic retry behaviour has not been independently tested.
- All four report types were tested through the API.
- Daily report generation was verified through the frontend.
- Actual booking completion through AI-generated slot
  selection has not been independently verified.
- Report grounding prompts were strengthened after an
  unsupported recommendation was observed during testing.

## 12. Current Limitations

- Local development uses existing frontend demo clinic data.
- Final database integration is pending.
- Clinic policy documents require formal approval before
  production use.
- FAQ retrieval uses keyword matching rather than vector
  embeddings.
- AI-generated narratives require administrative review.
- Prompt-based guardrails cannot guarantee factual accuracy.
- The assistant processes each question independently.
- Individual patient appointment lookup requires authorized
  backend integration.
- Internet connectivity and Gemini API availability are required.
- Gemini API quota and service availability may affect responses.
- AI-generated narratives are not currently included in the
  existing CSV or PDF report exports.
- Final production authentication and AWS deployment are pending.

## 13. Contribution Scope

Generative AI module developed by Sinchana M P.

Implemented contributions:

- Gemini API integration.
- Appointment Assistant.
- Administrative FAQ Assistant.
- AI Appointment Report Generator.
- Prompt engineering and safety instructions.
- Clinic policy knowledge base and retrieval.
- Function calling and structured output.
- FastAPI GenAI endpoints.
- React and Axios integration.
- Manual functional testing.
- Module documentation.

Final database integration, application-wide authentication,
branch merging and AWS deployment are handled separately
as part of the overall team implementation.
