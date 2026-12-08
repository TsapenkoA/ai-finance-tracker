from datetime import date
import logging
import re
from math import isfinite
from random import uniform
from time import monotonic, sleep
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.ai.prompts import parser_prompt
from app.ai.schemas import ModelResult
from app.api.errors import ApiError
from app.core.config import Settings

UNAVAILABLE = "AI is unavailable right now. You can still add transactions manually."
Model = TypeVar("Model", bound=BaseModel)
logger = logging.getLogger(__name__)


def unavailable() -> ApiError:
    return ApiError("ai_unavailable", UNAVAILABLE, status_code=503)


class GeminiClient:
    def __init__(
        self, settings: Settings, transport: httpx.BaseTransport | None = None
    ):
        self.settings = settings
        self.transport = transport

    def parse(self, text: str, today: date) -> ModelResult:
        return self.generate(parser_prompt(today), text, ModelResult)

    def generate(self, instruction: str, text: str, schema: type[Model]) -> Model:
        key = self.settings.gemini_api_key.get_secret_value()
        if not key or not self.settings.gemini_model:
            logger.warning(
                "gemini_failure reason=not_configured schema=%s", schema.__name__
            )
            raise unavailable()
        try:
            deadline = monotonic() + self.settings.gemini_timeout_seconds
            with httpx.Client(
                timeout=self.settings.gemini_timeout_seconds,
                transport=self.transport,
            ) as client:
                for attempt in range(3):
                    remaining = deadline - monotonic()
                    if remaining <= 0:
                        raise httpx.ReadTimeout("Gemini request budget exhausted")
                    response = client.post(
                        "https://generativelanguage.googleapis.com/v1beta/models/"
                        f"{self.settings.gemini_model}:generateContent",
                        headers={"x-goog-api-key": key},
                        timeout=remaining,
                        json={
                            "systemInstruction": {"parts": [{"text": instruction}]},
                            "contents": [{"role": "user", "parts": [{"text": text}]}],
                            "generationConfig": {
                                "responseMimeType": "application/json",
                                "responseJsonSchema": schema.model_json_schema(),
                            },
                        },
                    )
                    if attempt == 2 or response.status_code not in (
                        429, 502, 503, 504
                    ):
                        break
                    try:
                        delay = (
                            float(response.headers["Retry-After"])
                            if "Retry-After" in response.headers
                            else 2**attempt + uniform(0, 0.25)
                        )
                    except ValueError:
                        break
                    if (
                        not isfinite(delay)
                        or delay < 0
                        or delay >= deadline - monotonic()
                    ):
                        break
                    logger.warning(
                        "gemini_retry http_status=%s schema=%s model=%s attempt=%s",
                        response.status_code,
                        schema.__name__,
                        self.settings.gemini_model,
                        attempt + 2,
                    )
                    sleep(delay)
                response.raise_for_status()
            candidate = response.json()["candidates"][0]
            if candidate.get("finishReason") != "STOP":
                logger.warning(
                    "gemini_failure reason=incomplete_response schema=%s",
                    schema.__name__,
                )
                raise unavailable()
            output = "".join(
                part["text"]
                for part in candidate["content"]["parts"]
                if "text" in part and not part.get("thought")
            )
            return schema.model_validate_json(output)
        except (
            httpx.HTTPError,
            ValueError,
            KeyError,
            IndexError,
            TypeError,
            AttributeError,
            ValidationError,
        ) as error:
            provider_status = None
            if isinstance(error, httpx.HTTPStatusError):
                try:
                    provider_error = error.response.json().get("error", {})
                    status = (
                        provider_error.get("status")
                        if isinstance(provider_error, dict)
                        else None
                    )
                    if isinstance(status, str) and re.fullmatch(r"[A-Z_]{1,40}", status):
                        provider_status = status
                except (ValueError, AttributeError):
                    pass
            logger.warning(
                "gemini_failure reason=%s http_status=%s schema=%s model=%s provider_status=%s",
                type(error).__name__,
                error.response.status_code
                if isinstance(error, httpx.HTTPStatusError)
                else None,
                schema.__name__,
                self.settings.gemini_model,
                provider_status,
            )
            raise unavailable() from None
