"""Optional AWS S3 upload service with safe local storage fallback."""
from pathlib import Path
from typing import Tuple

from app.config import REPORTS_DIR, UPLOADS_DIR, settings


def save_file(content: bytes, filename: str, category: str = "uploads") -> Tuple[str, str]:
    """
    Save an uploaded CSV or generated report to AWS S3 if configured,
    otherwise persist locally under backend/storage/<category>/.
    Returns (storage_backend, location_uri).
    """
    safe_name = Path(filename).name.replace(" ", "_")

    if settings.aws_s3_bucket:
        try:
            import boto3  # optional dependency for AWS deployment

            s3_client = boto3.client("s3", region_name=settings.aws_region)
            key = f"mediflow/{category}/{safe_name}"
            s3_client.put_object(
                Bucket=settings.aws_s3_bucket,
                Key=key,
                Body=content,
            )
            return "s3", f"s3://{settings.aws_s3_bucket}/{key}"
        except Exception:
            # Fall back to local storage if boto3/credentials aren't active locally
            pass

    target_dir = REPORTS_DIR if category == "reports" else UPLOADS_DIR
    target_path = target_dir / safe_name
    target_path.write_bytes(content)
    return "local", str(target_path)

