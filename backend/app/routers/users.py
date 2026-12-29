"""User management endpoints (Admin RBAC protected)."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import User
from app.schemas.schemas import UserOut
from app.services.auth_service import require_roles
from app.utils.serializers import serialize_user

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("", response_model=list[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    return [serialize_user(u) for u in db.query(User).order_by(User.id.asc()).all()]


@router.patch("/{user_id}/role", response_model=UserOut)
def update_user_role(
    user_id: int,
    role: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    if role not in ("admin", "staff", "doctor"):
        raise HTTPException(status_code=400, detail="Role must be admin, staff, or doctor.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == current_user.id and role != "admin":
        raise HTTPException(status_code=400, detail="Admin cannot demote their own active account.")
    user.role = role
    db.commit()
    db.refresh(user)
    return serialize_user(user)

