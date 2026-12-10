import json
import logging
import re
from datetime import date
from math import isfinite
from random import uniform
from time import monotonic, sleep
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel

from app.assistant.contracts import AnswerReview
from app.drafts.contracts import ModelResult
from app.errors import AppError
from app.infrastructure.config import Settings
from app.infrastructure.prompts import ASSISTANT_REVIEW_PROMPT, parser_prompt

logger = logging.getLogger(__name__)
Model = TypeVar("Model", bound=BaseModel)
UNAVAILABLE = "AI is unavailable right now. You can still add transactions manually."
INVALID_RESPONSE = (
    "AI returned an invalid response. Please try again or add the transaction manually."
)


def unavailable() -> AppError:
    return AppError("ai_unavailable", UNAVAILABLE)


def invalid_response() -> AppError:
    return AppError("ai_invalid_response", INVALID_RESPONSE)


class GeminiClient:
    @staticmethod
    def provider_status(response):
        if response is None:
            return None
        try:
            error = response.json().get("error", {})
            status = error.get("status") if isinstance(error, dict) else None
            return (
                status
                if isinstance(status, str) and re.fullmatch(r"[A-Z_]{1,40}", status)
                else None
            )
        except (ValueError, AttributeError):
            return None

    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.settings = settings
        self.http = httpx.Client(timeout=settings.gemini_timeout_seconds, transport=transport)

    def close(self) -> None:
        self.http.close()

    def review_assistant(self, data: dict, *, deadline: float) -> AnswerReview:
        content = self._request(
            ASSISTANT_REVIEW_PROMPT,
            [{"role": "user", "parts": [{"text": json.dumps(data, ensure_ascii=False)}]}],
            schema=AnswerReview,
            deadline=deadline,
        )
        try:
            return AnswerReview.model_validate_json(self.text(content))
        except ValueError:
            logger.warning("gemini_failure reason=invalid_review")
            raise invalid_response() from None

    def parse(self, text: str, today: date) -> ModelResult:
        return self.generate(parser_prompt(today), text, ModelResult)

    def generate(self, instruction: str, text: str, schema: type[Model]) -> Model:
        content = self._request(
            instruction, [{"role": "user", "parts": [{"text": text}]}], schema=schema
        )
        try:
            return schema.model_validate_json(self.text(content))
        except ValueError:
            logger.warning("gemini_failure reason=invalid_output schema=%s", schema.__name__)
            raise invalid_response() from None

    def turn(
        self,
        instruction: str,
        contents: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        *,
        final: bool = False,
        deadline: float | None = None,
    ) -> dict[str, Any]:
        return self._request(instruction, contents, tools=tools, final=final, deadline=deadline)

    @staticmethod
    def text(content: dict[str, Any]) -> str:
        return "".join(
            part["text"]
            for part in content.get("parts", [])
            if isinstance(part.get("text"), str) and not part.get("thought")
        )

    def _request(
        self, instruction, contents, *, schema=None, tools=None, final=False, deadline=None
    ):
        key = self.settings.gemini_api_key.get_secret_value()
        if not key:
            logger.warning("gemini_failure reason=not_configured")
            raise unavailable()
        config: dict[str, Any] = {
            "temperature": 0,
            "maxOutputTokens": self.settings.gemini_max_output_tokens,
        }
        if schema:
            config.update(
                responseMimeType="application/json", responseJsonSchema=schema.model_json_schema()
            )
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": instruction}]},
            "contents": contents,
            "generationConfig": config,
        }
        if tools:
            payload["tools"] = [{"functionDeclarations": tools}]
            payload["toolConfig"] = {"functionCallingConfig": {"mode": "NONE" if final else "AUTO"}}
        limit = min(deadline or float("inf"), monotonic() + self.settings.gemini_timeout_seconds)
        response = None
        for attempt in range(3):
            response = None
            remaining = limit - monotonic()
            if remaining <= 0:
                break
            try:
                response = self.http.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{self.settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": key},
                    json=payload,
                    timeout=remaining,
                )
                if response.status_code not in (429, 502, 503, 504):
                    response.raise_for_status()
                    value = response.json()
                    candidate = value["candidates"][0]
                    if (
                        candidate.get("finishReason") != "STOP"
                        or not isinstance(candidate.get("content", {}).get("parts"), list)
                        or not candidate["content"]["parts"]
                        or not all(isinstance(part, dict) for part in candidate["content"]["parts"])
                    ):
                        raise ValueError("Incomplete response")
                    return candidate["content"]
                delay = float(response.headers.get("Retry-After", 2**attempt + uniform(0, 0.25)))
                reason = f"http_{response.status_code}"
            except httpx.TransportError as error:
                delay = 2**attempt + uniform(0, 0.25)
                reason = type(error).__name__
            except httpx.HTTPStatusError as error:
                logger.warning(
                    "gemini_failure reason=%s http_status=%s",
                    type(error).__name__,
                    response.status_code if response is not None else None,
                )
                raise unavailable() from None
            except (ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
                logger.warning(
                    "gemini_failure reason=invalid_response error_type=%s", type(error).__name__
                )
                raise invalid_response() from None
            if attempt == 2 or not isfinite(delay) or delay < 0 or delay >= limit - monotonic():
                logger.warning(
                    "gemini_failure reason=%s http_status=%s provider_status=%s error_type=%s model=%s",
                    reason,
                    response.status_code if response is not None else None,
                    self.provider_status(response),
                    "HTTPStatusError" if response is not None else reason,
                    self.settings.gemini_model,
                )
                break
            logger.warning(
                "gemini_retry reason=%s attempt=%s",
                re.sub(r"[^A-Za-z0-9_]", "", reason),
                attempt + 2,
            )
            sleep(delay)
        raise unavailable()
