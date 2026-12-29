"""Data Engineering & CSV ETL endpoints."""
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import CsvImportLog, User
from app.etl.pipeline import load_csv_pipeline, preview_csv_pipeline
from app.schemas.schemas import CsvLogOut, CsvTextRequest
from app.services.auth_service import require_roles
from app.utils.serializers import serialize_csv_log

router = APIRouter(prefix="/api/data", tags=["Data Engineering / ETL"])


@router.post("/preview-csv")
def preview_csv_text(payload: CsvTextRequest, db: Session = Depends(get_db)):
    return preview_csv_pipeline(payload.csvText, db)


@router.post("/upload-csv")
async def upload_csv_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    raw = await file.read()
    try:
        csv_text = raw.decode("utf-8")
    except UnicodeDecodeError:
        csv_text = raw.decode("latin-1")
    result = load_csv_pipeline(csv_text, file.filename, db)
    if result.get("error"):
        raise HTTPException(status_code=400, detail=result["error"])
    return result


@router.post("/import-csv-text")
def import_csv_text(
    payload: CsvTextRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "staff")),
):
    result = load_csv_pipeline(payload.csvText, payload.fileName, db)
    if result.get("error"):
        raise HTTPException(status_code=400, detail=result["error"])
    return result


@router.get("/logs", response_model=list[CsvLogOut])
def list_import_logs(db: Session = Depends(get_db)):
    rows = db.query(CsvImportLog).order_by(CsvImportLog.created_at.desc()).all()
    return [serialize_csv_log(r) for r in rows]

