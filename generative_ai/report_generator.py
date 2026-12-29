import json

from .data_service import DataService
from .llm_service import llm_service, LLMServiceError
from .prompts import REPORT_GENERATOR_PROMPT
from .schemas import ReportResponse


# ==========================================
# STRUCTURED REPORT OUTPUT SCHEMA
# ==========================================

REPORT_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "executiveSummary": {
            "type": "STRING"
        },
        "keyObservations": {
            "type": "ARRAY",
            "items": {
                "type": "STRING"
            }
        },
        "attendanceAnalysis": {
            "type": "STRING"
        },
        "recommendations": {
            "type": "ARRAY",
            "items": {
                "type": "STRING"
            }
        },
        "limitations": {
            "type": "ARRAY",
            "items": {
                "type": "STRING"
            }
        }
    },
    "required": [
        "executiveSummary",
        "keyObservations",
        "attendanceAnalysis",
        "recommendations",
        "limitations"
    ]
}


REPORT_TITLES = {
    "daily": "Daily Appointment Report",
    "weekly": "Weekly Appointment Report",
    "doctor": "Doctor-wise Appointment Report",
    "department": "Department-wise Appointment Report"
}


class ReportGenerator:

    # =====================================
    # 1. GENERATE ADMINISTRATIVE REPORT
    # =====================================

    async def generate(self, request):

        clinic_data = request.clinicData.model_dump(
            mode="json"
        )

        data_service = DataService(clinic_data)

        from_date = (
            request.fromDate.isoformat()
            if request.fromDate else None
        )

        to_date = (
            request.toDate.isoformat()
            if request.toDate else None
        )

        # =================================
        # 2. CALCULATE VERIFIED STATISTICS
        # =================================

        report_data = data_service.get_report_data(
            reportType=request.reportType,
            fromDate=from_date,
            toDate=to_date,
            filterEntity=request.filterEntity
        )

        title = REPORT_TITLES[
            request.reportType
        ]

        summary = report_data["summary"]

        # =================================
        # 3. HANDLE EMPTY DATA
        # =================================

        if summary["total"] == 0:

            return ReportResponse(
                title=title,
                **report_data,
                executiveSummary=(
                    "No appointment records were found "
                    "for the selected report criteria."
                ),
                keyObservations=[],
                attendanceAnalysis=(
                    "Attendance and cancellation analysis "
                    "cannot be performed without records."
                ),
                recommendations=[
                    "Review the selected date range "
                    "and report filters."
                ],
                limitations=[
                    "No matching appointment records "
                    "are available."
                ]
            )

        # =================================
        # 4. PREPARE GROUNDED AI PROMPT
        # =================================

        prompt = json.dumps(
            {
                "reportTitle": title,
                "reportData": report_data,
                "metricDefinitions": {
                    "completionRate": (
                        "Completed appointments divided "
                        "by total appointments, multiplied "
                        "by 100."
                    ),
                    "cancellationRate": (
                        "Cancelled appointments divided "
                        "by total appointments, multiplied "
                        "by 100."
                    ),
                    "noShowRate": (
                        "Missed appointments divided by "
                        "the sum of completed and missed "
                        "appointments, multiplied by 100."
                    )
                },
                "instruction": (
                    "Generate a concise administrative "
                    "appointment report. Use only the "
                    "provided statistics. Do not invent "
                    "numbers, causes or comparisons. "
                    "Provide three to five observations "
                    "and practical recommendations where "
                    "supported by the data."
                )
            },
            ensure_ascii=False
        )

        # =================================
        # 5. GENERATE REPORT USING GEMINI
        # =================================

        result = await llm_service.generate(
            prompt=prompt,
            system_instruction=REPORT_GENERATOR_PROMPT,
            response_schema=REPORT_RESPONSE_SCHEMA
        )

        if result.get("type") != "json":

            raise LLMServiceError(
                "Unexpected report generation response."
            )

        generated = result.get("data")

        if not isinstance(generated, dict):

            raise LLMServiceError(
                "Invalid generated report format."
            )

        # =================================
        # 6. VALIDATE GENERATED CONTENT
        # =================================

        executive_summary = self.validate_text(
            generated.get("executiveSummary")
        )

        attendance_analysis = self.validate_text(
            generated.get("attendanceAnalysis")
        )

        key_observations = self.validate_list(
            generated.get("keyObservations")
        )

        recommendations = self.validate_list(
            generated.get("recommendations")
        )

        limitations = self.validate_list(
            generated.get("limitations")
        )

        limitations.append(
            "This report reflects only the supplied "
            "appointment records and selected filters."
        )

        limitations.append(
            "AI-generated observations should be reviewed "
            "before administrative decisions are made."
        )

        # =================================
        # 7. RETURN COMPLETE REPORT
        # =================================

        return ReportResponse(
            title=title,
            **report_data,
            executiveSummary=executive_summary,
            keyObservations=key_observations,
            attendanceAnalysis=attendance_analysis,
            recommendations=recommendations,
            limitations=limitations
        )

    # =====================================
    # 8. VALIDATION HELPERS
    # =====================================

    @staticmethod
    def validate_text(value):

        if not isinstance(value, str):

            raise LLMServiceError(
                "Invalid report text received."
            )

        if not value.strip():

            raise LLMServiceError(
                "Generated report contains empty text."
            )

        return value.strip()

    @staticmethod
    def validate_list(value):

        if not isinstance(value, list):

            raise LLMServiceError(
                "Invalid report section received."
            )

        if any(
            not isinstance(item, str)
            for item in value
        ):

            raise LLMServiceError(
                "Invalid report section content."
            )

        return [
            item.strip()
            for item in value
            if item.strip()
        ]


report_generator = ReportGenerator()