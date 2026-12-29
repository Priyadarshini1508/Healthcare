"""Application settings loaded from environment variables."""
from datetime import date
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
ARTIFACTS_DIR = BASE_DIR / "app" / "ml_models" / "artifacts"
UPLOADS_DIR = BASE_DIR / "storage" / "uploads"
REPORTS_DIR = BASE_DIR / "storage" / "reports"


def get_today_iso() -> str:
    """Return real-time current local date (YYYY-MM-DD)."""
    return date.today().isoformat()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "MediFlow AI API"
    app_version: str = "2.0.0"
    environment: str = "development"
    clinic_name: str = "MediFlow AI Multispecialty Clinic, Bengaluru"
    clinic_today: str | None = None  # None = always use real-time today

    # Database: SQLite for local dev, swap to PostgreSQL URL in production
    database_url: str = f"sqlite:///{(BASE_DIR / 'mediflow.db').as_posix()}"

    # Security / JWT (override SECRET_KEY in production via environment variable)
    secret_key: str = "change-this-dev-secret-key-in-production-mediflow-ai"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 12

    # CORS origins for React frontend
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # SMTP Email Reminder Settings (configure in backend/.env for real inbox delivery)
    smtp_host: str | None = None          # e.g. smtp.gmail.com
    smtp_port: int = 587
    smtp_user: str | None = None          # e.g. clinic@gmail.com
    smtp_password: str | None = None      # e.g. 16-char Gmail App Password
    smtp_from: str | None = None          # defaults to smtp_user
    smtp_use_tls: bool = True
    reminder_lead_hours: int = 2          # e.g. 2h before 2:00 PM -> sends at 12:00 PM
    send_booking_email: bool = True
    enable_email_scheduler: bool = True

    # Optional Generative AI provider keys (never hardcode secrets!)
    gemini_api_key: str | None = None
    groq_api_key: str | None = None
    llm_model: str = "gemini-2.0-flash"

    # Optional AWS S3 configuration
    aws_s3_bucket: str | None = None
    aws_region: str = "ap-south-1"
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None

    @property
    def today(self) -> str:
        return self.clinic_today or get_today_iso()


settings = Settings()

# Ensure local directories exist
for folder in (DATA_DIR, ARTIFACTS_DIR, UPLOADS_DIR, REPORTS_DIR):
    folder.mkdir(parents=True, exist_ok=True)
