"""
Standalone PySpark ETL demonstration script for large-scale healthcare appointment datasets.

Run locally (requires Java 8/11/17 + pyspark):
    pip install pyspark
    python -m app.etl.pyspark_demo
"""
from pathlib import Path


def run_pyspark_etl(input_csv: str, output_dir: str) -> None:
    try:
        from pyspark.sql import SparkSession
        from pyspark.sql import functions as F
    except ImportError:
        print(
            "PySpark is not installed in this environment.\n"
            "Install with: pip install pyspark (requires Java 8/11/17).\n"
            "For standard dataset sizes, use app/etl/pipeline.py (Pandas ETL)."
        )
        return

    spark = (
        SparkSession.builder
        .appName("MediFlowAI-Appointment-ETL")
        .master("local[*]")
        .getOrCreate()
    )

    try:
        # 1. Extract
        df = spark.read.option("header", True).option("inferSchema", True).csv(input_csv)
        print(f"[Extract] Raw rows loaded: {df.count()}")

        # 2. Transform: Deduplicate, fill nulls, derive operational flags
        df_clean = (
            df.dropDuplicates()
            .fillna({"reminder_sent": 0, "lead_time_days": 3, "department": "General Medicine"})
            .withColumn(
                "time_window",
                F.when(F.col("hour_of_day") < 12, "Morning (09-12)")
                .when(F.col("hour_of_day") < 15, "Midday (12-15)")
                .otherwise("Late Afternoon (15-18)"),
            )
            .withColumn(
                "long_lead_flag",
                F.when(F.col("lead_time_days") >= 14, 1).otherwise(0),
            )
        )
        print(f"[Transform] Cleaned rows: {df_clean.count()}")

        # 3. Aggregate: Department & Time Window operational KPIs
        dept_summary = (
            df_clean.groupBy("department", "time_window")
            .agg(
                F.count("*").alias("total_appointments"),
                F.round(F.avg("lead_time_days"), 2).alias("avg_lead_time_days"),
                F.round(F.avg("prior_attendance_rate"), 2).alias("avg_prior_attendance"),
                F.round(F.avg("no_show") * 100, 2).alias("no_show_rate_pct"),
            )
            .orderBy("department", "time_window")
        )
        dept_summary.show(30, truncate=False)

        # 4. Load: Write Parquet warehouse dataset (ready for S3 / Athena)
        Path(output_dir).mkdir(parents=True, exist_ok=True)
        dept_summary.write.mode("overwrite").parquet(output_dir)
        print(f"[Load] Aggregated Parquet written to: {output_dir}")
    finally:
        spark.stop()


if __name__ == "__main__":
    base = Path(__file__).resolve().parent.parent.parent
    run_pyspark_etl(
        input_csv=str(base / "data" / "appointments_dataset.csv"),
        output_dir=str(base / "storage" / "warehouse" / "department_summary"),
    )

