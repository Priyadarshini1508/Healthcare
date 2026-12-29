"""
AWS Lambda Handler Example for MediFlow AI:
Triggered by S3 ObjectCreated events on CSV uploads or EventBridge scheduled report jobs.

Deploy behind an IAM role with least-privilege permissions:
- s3:GetObject, s3:PutObject on arn:aws:s3:::mediflow-ai-reports-bucket/mediflow/*
- logs:CreateLogGroup, logs:CreateLogStream, logs:PutLogEvents (CloudWatch)
"""
import csv
import io
import json
import logging
from datetime import datetime, timezone

logger = logging.getLogger()
logger.setLevel(logging.INFO)


def lambda_handler(event, context):
    """Validate uploaded CSV files from S3 or emit a scheduled report summary."""
    logger.info("Received event: %s", json.dumps(event))

    # Case 1: S3 Upload Trigger
    if "Records" in event and event["Records"]:
        import boto3

        s3 = boto3.client("s3")
        summaries = []
        for record in event["Records"]:
            bucket = record["s3"]["bucket"]["name"]
            key = record["s3"]["object"]["key"]
            logger.info("Validating CSV: s3://%s/%s", bucket, key)

            obj = s3.get_object(Bucket=bucket, Key=key)
            body = obj["Body"].read().decode("utf-8", errors="replace")
            reader = csv.DictReader(io.StringIO(body))
            rows = list(reader)

            valid = sum(
                1 for r in rows
                if (r.get("patient_name") or r.get("patient"))
                and (r.get("date") or r.get("appointment_date"))
                and (r.get("time") or r.get("appointment_time"))
            )
            invalid = len(rows) - valid
            summary = {
                "bucket": bucket,
                "key": key,
                "totalRows": len(rows),
                "validRows": valid,
                "invalidRows": invalid,
                "validatedAt": datetime.now(timezone.utc).isoformat(),
            }
            summaries.append(summary)
            logger.info("Validation summary: %s", json.dumps(summary))

        return {"statusCode": 200, "body": json.dumps({"results": summaries})}

    # Case 2: EventBridge Scheduled Report Job
    return {
        "statusCode": 200,
        "body": json.dumps({
            "job": "scheduled_daily_report",
            "status": "completed",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }),
    }

