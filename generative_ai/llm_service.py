import asyncio
import json
import httpx

from .config import (
    GEMINI_API_KEY,
    GEMINI_MODEL,
    GEMINI_BASE_URL,
    REQUEST_TIMEOUT,
    MAX_OUTPUT_TOKENS,
    TEMPERATURE
)


class LLMServiceError(Exception):
    """Raised when Gemini cannot process a request."""
    pass


class LLMService:

    def __init__(self):
        self.api_key = GEMINI_API_KEY
        self.model = GEMINI_MODEL
        self.base_url = GEMINI_BASE_URL
        self.timeout = REQUEST_TIMEOUT

    async def generate(
        self,
        prompt,
        system_instruction=None,
        response_schema=None,
        tools=None,
        contents=None
    ):

        if not self.api_key:
            raise LLMServiceError(
                "Gemini API key is not configured."
            )

        url = (
            f"{self.base_url}/models/"
            f"{self.model}:generateContent"
        )

        headers = {
            "x-goog-api-key": self.api_key,
            "Content-Type": "application/json"
        }

        payload = {
            "contents": contents if contents is not None else [
                {
                    "role": "user",
                    "parts": [{"text": prompt}]
                }
            ],
            "generationConfig": {
                "temperature": TEMPERATURE,
                "maxOutputTokens": MAX_OUTPUT_TOKENS
            }
        }

        if system_instruction:
            payload["systemInstruction"] = {
                "parts": [
                    {"text": system_instruction}
                ]
            }

        if response_schema and tools:
            raise LLMServiceError(
                "Use structured output and tools "
                "in separate generation requests."
            )

        if response_schema:
            payload["generationConfig"].update({
                "responseMimeType": "application/json",
                "responseSchema": response_schema
            })

        if tools:
            payload["tools"] = tools

        try:
            async with httpx.AsyncClient(
                timeout=self.timeout
            ) as client:

            

                max_attempts = 3
                retryable_statuses = {500, 502, 503, 504}

                for attempt in range(max_attempts):

                    try:
                        response = await client.post(
                            url,
                            headers=headers,
                            json=payload
                        )

                        response.raise_for_status()
                        result = response.json()
                        break

                    except httpx.HTTPStatusError as error:

                        if (
                            error.response.status_code
                            not in retryable_statuses
                            or attempt == max_attempts - 1
                        ):
                            raise

                    except (
                        httpx.TimeoutException,
                        httpx.NetworkError
                    ):

                        if attempt == max_attempts - 1:
                            raise

                    await asyncio.sleep(2 ** attempt)

        except httpx.TimeoutException:
            raise LLMServiceError(
                "Gemini request timed out."
            ) from None

        except httpx.HTTPStatusError as error:

            status = error.response.status_code

            messages = {
                400: "Invalid Gemini request.",
                401: "Invalid Gemini API key.",
                403: "Gemini API access denied.",
                404: "Gemini model not available.",
                429: "Gemini quota or rate limit exceeded."
            }

            raise LLMServiceError(
                messages.get(
                    status,
                    f"Gemini API error: {status}"
                )
            ) from None

        except httpx.RequestError:
            raise LLMServiceError(
                "Unable to connect to Gemini."
            ) from None

        except ValueError:
            raise LLMServiceError(
                "Invalid response received from Gemini."
            ) from None

        candidates = result.get("candidates", [])

        if not candidates:
            raise LLMServiceError(
                "Gemini returned no response."
            )

        candidate = candidates[0]

        finish_reason = candidate.get("finishReason")

        if finish_reason not in (None, "STOP"):
            raise LLMServiceError(
                f"Gemini response incomplete: {finish_reason}"
            )

        content = candidate.get("content", {})
        parts = content.get("parts", [])

        text = "\n".join(
            part["text"]
            for part in parts
            if "text" in part and not part.get("thought")
        ).strip()

        function_calls = [
            part["functionCall"]
            for part in parts
            if "functionCall" in part
        ]

        if function_calls:
            return {
                "type": "function_call",
                "function_calls": function_calls,
                "content": content
            }

        if not text:
            raise LLMServiceError(
                "Gemini returned an empty response."
            )

        if response_schema:
            try:
                return {
                    "type": "json",
                    "data": json.loads(text)
                }

            except json.JSONDecodeError:
                raise LLMServiceError(
                    "Gemini returned invalid JSON."
                ) from None

        return {
            "type": "text",
            "text": text
        }


llm_service = LLMService()