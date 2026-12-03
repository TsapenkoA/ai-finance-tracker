from datetime import date
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.ai.prompts import parser_prompt
from app.ai.schemas import ModelResult
from app.api.errors import ApiError
from app.core.config import Settings

UNAVAILABLE = "AI is unavailable right now. You can still add transactions manually."
Model = TypeVar("Model", bound=BaseModel)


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
            raise unavailable()
        try:
            with httpx.Client(
                timeout=self.settings.gemini_timeout_seconds,
                transport=self.transport,
            ) as client:
                response = client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{self.settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": key},
                    json={
                        "systemInstruction": {"parts": [{"text": instruction}]},
                        "contents": [{"role": "user", "parts": [{"text": text}]}],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "responseJsonSchema": schema.model_json_schema(),
                        },
                    },
                )
                response.raise_for_status()
            candidate = response.json()["candidates"][0]
            if candidate.get("finishReason") != "STOP":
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
        ):
            raise unavailable() from None
