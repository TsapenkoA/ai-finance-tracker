import httpx
import pytest

from app.ai.client import GeminiClient
from app.ai.schemas import ModelResult
from app.api.errors import ApiError
from app.core.config import Settings


def test_provider_diagnostics_exclude_key_prompt_and_response(caplog):
    settings = Settings(_env_file=None, gemini_api_key="private-key")
    transport = httpx.MockTransport(lambda request: httpx.Response(429, json={"error": "private-provider-body"}))
    with pytest.raises(ApiError):
        GeminiClient(settings, transport).generate("private-prompt", "private-question", ModelResult)
    log = " ".join(record.getMessage() for record in caplog.records if record.name == "app.ai.client")
    assert "http_status=429" in log and "HTTPStatusError" in log
    assert not any(value in log for value in ("private-key", "private-prompt", "private-question", "private-provider-body"))
