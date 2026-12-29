"""Analytics & dashboard KPI endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import Notification, User
from app.services.analytics_service import (
    get_daily_forecast,
    get_department_demand,
    get_kpis,
    get_upcoming_risk_queue,
)
from app.services.auth_service import get_optional_user
from app.services.ml_service import get_clusters
from app.utils.serializers import serialize_notification

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/kpis")
def kpis(db: Session = Depends(get_db)):
    return get_kpis(db)


@router.get("/daily-forecast")
def daily_forecast(
    daysBack: int = Query(default=6, ge=1, le=30),
    daysForward: int = Query(default=5, ge=1, le=14),
    db: Session = Depends(get_db),
):
    return get_daily_forecast(db, days_back=daysBack, days_forward=daysForward)


@router.get("/department-demand")
def department_demand(db: Session = Depends(get_db)):
    return get_department_demand(db)


@router.get("/risk-queue")
def risk_queue(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    doc_scope = (
        current_user.doctor_id
        if current_user and current_user.role == "doctor" and current_user.doctor_id
        else None
    )
    return get_upcoming_risk_queue(db, doctor_id=doc_scope)


@router.get("/clusters")
def clusters():
    return get_clusters()


@router.get("/notifications")
def list_notifications(db: Session = Depends(get_db)):
    rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(30).all()
    return [serialize_notification(n) for n in rows]


@router.post("/notifications/mark-read")
def mark_notifications_read(db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.unread.is_(True)).update({"unread": False})
    db.commit()
    return {"message": "All notifications marked as read."}

