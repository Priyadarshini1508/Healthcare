"""Operational Reports & Export API (JSON + AI Narrative + CSV + PDF)."""
import csv
import io

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import get_db
from app.database.models import Appointment, Doctor, Patient
from app.database.seed import DEPARTMENTS
from app.services.ai_service import generate_report_narrative
from app.services.s3_service import save_file
from app.utils.serializers import format_time_12h

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _build_report(
    db: Session,
    report_type: str,
    from_date: str | None = None,
    to_date: str | None = None,
    entity_id: str | None = None,
) -> dict:
    today = settings.today
    appointments = db.query(Appointment).all()
    patients = {p.id: p for p in db.query(Patient).all()}
    doctors = {d.id: d for d in db.query(Doctor).all()}

    in_range = [
        a for a in appointments
        if (not from_date or a.date >= from_date) and (not to_date or a.date <= to_date)
    ]

    if report_type == "daily":
        todays = sorted([a for a in appointments if a.date == today], key=lambda x: x.time)
        rows = [
            [
                format_time_12h(a.time),
                patients[a.patient_id].full_name if a.patient_id in patients else a.patient_id,
                doctors[a.doctor_id].name if a.doctor_id in doctors else a.doctor_id,
                a.department,
                a.status,
            ]
            for a in todays
        ]
        summary = {
            "total": len(todays),
            "completed": sum(1 for a in todays if a.status == "Completed"),
            "cancelled": sum(1 for a in todays if a.status in ("Cancelled", "Missed")),
        }
        return {
            "title": f"Daily Operations Report — {today}",
            "headers": ["Time", "Patient", "Doctor", "Department", "Status"],
            "rows": rows,
            "summary": summary,
            "filename": f"mediflow_daily_{today}.csv",
        }

    if report_type == "doctor":
        target_docs = list(doctors.values())
        if entity_id and entity_id != "All":
            target_docs = [d for d in target_docs if d.id == entity_id]
        rows = []
        for doc in target_docs:
            doc_appts = [a for a in in_range if a.doctor_id == doc.id]
            comp = sum(1 for a in doc_appts if a.status == "Completed")
            canc = sum(1 for a in doc_appts if a.status in ("Cancelled", "Missed"))
            rows.append([
                doc.name,
                doc.department,
                f"{doc.shift_start}–{doc.shift_end}",
                f"{len(doc_appts)} ({comp} done / {canc} missed)",
                "Available" if doc.available else "Unavailable",
            ])
        summary = {
            "total": len(in_range),
            "completed": sum(1 for a in in_range if a.status == "Completed"),
            "cancelled": sum(1 for a in in_range if a.status in ("Cancelled", "Missed")),
        }
        return {
            "title": "Doctor-Wise Operational Utilization Report",
            "headers": ["Doctor", "Department", "Shift Hours", "Appointments", "Availability"],
            "rows": rows,
            "summary": summary,
            "filename": f"mediflow_doctors_{today}.csv",
        }

    if report_type == "department":
        target_depts = DEPARTMENTS if not entity_id or entity_id == "All" else [entity_id]
        rows = []
        for dept in target_depts:
            dept_appts = [a for a in in_range if a.department == dept]
            comp = sum(1 for a in dept_appts if a.status == "Completed")
            canc = sum(1 for a in dept_appts if a.status in ("Cancelled", "Missed"))
            rate = 100 if not dept_appts else round(((len(dept_appts) - canc) / len(dept_appts)) * 100)
            rows.append([dept, str(len(dept_appts)), str(comp), str(canc), f"{rate}% fulfillment"])
        summary = {
            "total": len(in_range),
            "completed": sum(1 for a in in_range if a.status == "Completed"),
            "cancelled": sum(1 for a in in_range if a.status in ("Cancelled", "Missed")),
        }
        return {
            "title": "Department-Wise Performance Report",
            "headers": ["Department", "Total Volume", "Completed", "Cancelled/Missed", "Fulfillment"],
            "rows": rows,
            "summary": summary,
            "filename": f"mediflow_departments_{today}.csv",
        }

    # weekly
    rows = [
        [
            f"{a.date} {format_time_12h(a.time)}",
            patients[a.patient_id].full_name if a.patient_id in patients else a.patient_id,
            doctors[a.doctor_id].name if a.doctor_id in doctors else a.doctor_id,
            a.department,
            a.status,
        ]
        for a in in_range[:50]
    ]
    summary = {
        "total": len(in_range),
        "completed": sum(1 for a in in_range if a.status == "Completed"),
        "cancelled": sum(1 for a in in_range if a.status in ("Cancelled", "Missed")),
    }
    return {
        "title": f"Weekly Scheduling Report ({from_date or 'start'} to {to_date or 'end'})",
        "headers": ["Date & Time", "Patient", "Doctor", "Department", "Status"],
        "rows": rows,
        "summary": summary,
        "filename": f"mediflow_weekly_{today}.csv",
    }


@router.get("")
@router.get("/generate")
def generate_report(
    reportType: str = Query(default="daily", pattern="^(daily|weekly|doctor|department)$"),
    fromDate: str | None = Query(default=None),
    toDate: str | None = Query(default=None),
    entityId: str | None = Query(default=None),
    includeAiSummary: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    report = _build_report(db, reportType, fromDate, toDate, entityId)
    if includeAiSummary:
        ai_info = generate_report_narrative(report["summary"], report["title"])
        report["aiSummary"] = ai_info["narrative"]
        report["aiEngine"] = ai_info["engine"]
    return report


@router.get("/export-csv")
def export_report_csv(
    reportType: str = Query(default="daily", pattern="^(daily|weekly|doctor|department)$"),
    fromDate: str | None = Query(default=None),
    toDate: str | None = Query(default=None),
    entityId: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    report = _build_report(db, reportType, fromDate, toDate, entityId)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(report["headers"])
    writer.writerows(report["rows"])
    csv_bytes = buffer.getvalue().encode("utf-8")

    # Archive copy to S3 if configured, else local storage
    save_file(csv_bytes, report["filename"], category="reports")

    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{report["filename"]}"'},
    )


@router.get("/export-pdf")
def export_report_pdf(
    reportType: str = Query(default="daily", pattern="^(daily|weekly|doctor|department)$"),
    fromDate: str | None = Query(default=None),
    toDate: str | None = Query(default=None),
    entityId: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    report = _build_report(db, reportType, fromDate, toDate, entityId)
    ai_info = generate_report_narrative(report["summary"], report["title"])

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(report["title"], styles["Title"]),
        Spacer(1, 8),
        Paragraph(
            f"Total: {report['summary']['total']} | Completed: {report['summary']['completed']} | "
            f"Cancelled/Missed: {report['summary']['cancelled']}",
            styles["Normal"],
        ),
        Spacer(1, 10),
        Paragraph("AI Operational Summary", styles["Heading3"]),
        Paragraph(ai_info["narrative"].replace("\n", "<br/>"), styles["Normal"]),
        Spacer(1, 12),
    ]

    table_data = [report["headers"]] + report["rows"]
    tbl = Table(table_data, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0D9488")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(tbl)
    doc.build(elements)

    pdf_bytes = buf.getvalue()
    pdf_name = report["filename"].replace(".csv", ".pdf")
    save_file(pdf_bytes, pdf_name, category="reports")

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{pdf_name}"'},
    )

