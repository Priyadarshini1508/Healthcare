import json
from datetime import date, timedelta

from .data_service import DataService
from .llm_service import llm_service, LLMServiceError
from .prompts import APPOINTMENT_ASSISTANT_PROMPT
from .faq_assistant import faq_assistant
from .schemas import ChatResponse


# ==========================================
# GEMINI FUNCTION DECLARATIONS
# ==========================================

APPOINTMENT_TOOLS = [
    {
        "functionDeclarations": [
            {
                "name": "get_doctors",
                "description": (
                    "Retrieve clinic doctors and their "
                    "availability, departments and schedules."
                ),
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "department": {
                            "type": "STRING"
                        },
                        "available_only": {
                            "type": "BOOLEAN"
                        },
                        "doctorId": {
                            "type": "STRING"
                        }
                    }
                }
            },
            {
                "name": "get_available_slots",
                "description": (
                    "Find available appointment slots "
                    "for a specific date, department "
                    "or doctor."
                ),
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "appointment_date": {
                            "type": "STRING",
                            "description": "Date in YYYY-MM-DD format"
                        },
                        "department": {
                            "type": "STRING"
                        },
                        "doctorId": {
                            "type": "STRING"
                        },
                        "start_time": {
                            "type": "STRING",
                            "description": "Time in HH:MM format"
                        },
                        "end_time": {
                            "type": "STRING",
                            "description": "Time in HH:MM format"
                        }
                    },
                    "required": [
                        "appointment_date"
                    ]
                }
            },
            {
                "name": "get_appointment_statistics",
                "description": (
                    "Calculate appointment counts, "
                    "attendance, cancellations and "
                    "no-show statistics."
                ),
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "fromDate": {
                            "type": "STRING"
                        },
                        "toDate": {
                            "type": "STRING"
                        },
                        "doctorId": {
                            "type": "STRING"
                        },
                        "department": {
                            "type": "STRING"
                        }
                    }
                }
            },
            {
                "name": "get_clinic_policies",
                "description": (
                    "Retrieve administrative clinic policies "
                    "for booking, cancellation, rescheduling, "
                    "operating hours and reminders."
                ),
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "question": {
                            "type": "STRING"
                        }
                    },
                    "required": [
                        "question"
                    ]
                }
            }
        ]
    }
]


MAX_TOOL_ROUNDS = 4
MAX_DISPLAY_SLOTS = 12


class AppointmentAssistant:

    # =====================================
    # 1. EXECUTE APPROVED FUNCTIONS
    # =====================================

    def execute_function(
        self,
        function_name,
        arguments,
        data_service
    ):

        allowed_functions = {
            "get_doctors":
                data_service.get_doctors,

            "get_available_slots":
                data_service.get_available_slots,

            "get_appointment_statistics":
                data_service.get_appointment_statistics
        }

        if not isinstance(arguments, dict):
            return {
                "error": "Invalid function arguments."
            }

        try:

            if function_name == "get_clinic_policies":

                question = arguments.get("question", "")

                if not isinstance(question, str):
                    return {
                        "error": "Invalid policy question."
                    }

                policies = faq_assistant.retrieve_policies(
                    question
                )

                return {
                    "policies": [
                        {
                            "id": policy["id"],
                            "title": policy["title"],
                            "content": policy["content"]
                        }
                        for policy in policies
                    ]
                }

            if function_name not in allowed_functions:

                return {
                    "error": "Function is not permitted."
                }

            result = allowed_functions[function_name](
                **arguments
            )

            if function_name == "get_available_slots":

                return {
                    "totalAvailableSlots": len(result),
                    "slots": result[:MAX_DISPLAY_SLOTS]
                }

            return {
                "data": result
            }

        except (TypeError, ValueError, KeyError):

            return {
                "error": (
                    "Unable to retrieve information. "
                    "Check the supplied filters."
                )
            }

    # =====================================
    # 2. GENERATE APPOINTMENT RESPONSE
    # =====================================

    async def answer(self, request):

        message = request.message.strip()

        if not message:

            return ChatResponse(
                title="Appointment Assistant",
                text="Please enter your question.",
                sourceType="General Guidance"
            )

        clinic_data = request.clinicData.model_dump(
            mode="json"
        )

        data_service = DataService(clinic_data)

        today = date.fromisoformat(
            data_service.today
        )

        tomorrow = today + timedelta(days=1)

        prompt = json.dumps(
            {
                "question": message,
                "clinicToday": today.isoformat(),
                "clinicTomorrow": tomorrow.isoformat(),
                "departments": sorted({
                    doctor["department"]
                    for doctor in clinic_data["doctors"]
                }),
                "doctorDirectory": [
                    {
                        "id": doctor["id"],
                        "name": doctor["name"],
                        "department": doctor["department"]
                    }
                    for doctor in clinic_data["doctors"]
                ],
                "instruction": (
                    "Use approved functions for all "
                    "clinic-specific facts. Resolve doctor "
                    "names using the supplied directory. "
                    "Use exact department names. "
                    "Do not provide clinical advice. "
                    "When presenting available slots, "
                    "use only the returned slots."
                )
            },
            ensure_ascii=False
        )

        contents = [
            {
                "role": "user",
                "parts": [
                    {"text": prompt}
                ]
            }
        ]

        verified_slots = []
        verified_sources = {}

        used_clinic_data = False
        used_policy_data = False

        # =================================
        # 3. FUNCTION CALLING LOOP
        # =================================

        for _ in range(MAX_TOOL_ROUNDS):

            result = await llm_service.generate(
                prompt=prompt,
                system_instruction=(
                    APPOINTMENT_ASSISTANT_PROMPT
                ),
                tools=APPOINTMENT_TOOLS,
                contents=contents
            )

            if result["type"] == "text":

                source_type = "General Guidance"

                if used_clinic_data:
                    source_type = "Clinic Data"

                elif used_policy_data:
                    source_type = "Clinic Policy"

                action = None
                action_label = None

                if verified_slots:

                    action = "book_appointment"
                    action_label = "Book Appointment"

                return ChatResponse(
                    title="Appointment Assistant",
                    text=result["text"],
                    sourceType=source_type,
                    slots=verified_slots[
                        :MAX_DISPLAY_SLOTS
                    ],
                    sources=list(
                        verified_sources.values()
                    ),
                    action=action,
                    actionLabel=action_label
                )

            if result["type"] != "function_call":

                raise LLMServiceError(
                    "Unexpected appointment assistant response."
                )

            # Preserve Gemini's original model response,
            # including function-call metadata.

            contents.append(
                result["content"]
            )

            function_responses = []

            for function_call in result["function_calls"]:

                function_name = function_call.get(
                    "name", ""
                )

                arguments = function_call.get(
                    "args", {}
                )

                function_result = self.execute_function(
                    function_name,
                    arguments,
                    data_service
                )

                if "error" not in function_result:

                    if function_name in {
                        "get_doctors",
                        "get_available_slots",
                        "get_appointment_statistics"
                    }:

                        used_clinic_data = True

                    if function_name == "get_available_slots":

                        for slot in function_result.get(
                            "slots", []
                        ):

                            if slot not in verified_slots:
                                verified_slots.append(slot)

                    if function_name == "get_clinic_policies":

                        for policy in function_result.get(
                            "policies", []
                        ):

                            used_policy_data = True

                            verified_sources[policy["id"]] = {
                                "id": policy["id"],
                                "title": policy["title"]
                            }

                function_response = {
                    "name": function_name,
                    "response": function_result
                }

                if function_call.get("id"):

                    function_response["id"] = (
                        function_call["id"]
                    )

                function_responses.append({
                    "functionResponse": function_response
                })

            contents.append({
                "role": "user",
                "parts": function_responses
            })

        # =================================
        # 4. SAFE FALLBACK
        # =================================

        return ChatResponse(
            title="Appointment Assistant",
            text=(
                "I could not complete your request. "
                "Please try asking a more specific "
                "appointment-related question."
            ),
            sourceType="Unavailable"
        )


appointment_assistant = AppointmentAssistant()