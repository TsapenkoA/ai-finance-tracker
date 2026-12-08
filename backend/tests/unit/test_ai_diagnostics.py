import httpx
import pytest

from app.ai.client import GeminiClient
from app.ai.schemas import ModelResult
from app.api.errors import ApiError
from app.core.config import Settings


def test_provider_diagnostics_exclude_key_prompt_and_response(caplog):
    settings = Settings(_env_file=None, gemini_api_key="private-key")
    transport = httpx.MockTransport(
        lambda request: httpx.Response(429, json={"error": "private-provider-body"})
    )
    with pytest.raises(ApiError):
        GeminiClient(settings, transport).generate(
            "private-prompt", "private-question", ModelResult
        )
    log = " ".join(
        record.getMessage()
        for record in caplog.records
        if record.name == "app.ai.client"
    )
    assert "http_status=429" in log and "HTTPStatusError" in log
    assert not any(
        value in log
        for value in (
            "private-key",
            "private-prompt",
            "private-question",
            "private-provider-body",
        )
    )


def test_provider_status_is_logged_without_error_message(caplog, monkeypatch):
    monkeypatch.setattr("app.ai.client.sleep", lambda _: None)
    transport = httpx.MockTransport(
        lambda _: httpx.Response(
            503,
            json={"error": {"status": "UNAVAILABLE", "message": "private-provider-body"}},
        )
    )
    with pytest.raises(ApiError):
        GeminiClient(
            Settings(_env_file=None, gemini_api_key="private-key"), transport
        ).generate("private-prompt", "private-question", ModelResult)
    log = " ".join(
        record.getMessage() for record in caplog.records if record.name == "app.ai.client"
    )
    assert "provider_status=UNAVAILABLE" in log
    assert "private-provider-body" not in log and "private-key" not in log
