import json

import httpx
import pytest

from app.drafts.contracts import ModelResult
from app.errors import AppError
from app.infrastructure.config import Settings
from app.infrastructure.gemini import GeminiClient


def settings():
    return Settings(_env_file=None, gemini_api_key="private-key", gemini_timeout_seconds=5)


@pytest.mark.parametrize("status", [429, 502, 503, 504])
def test_temporary_failure_retries_once_with_the_same_input(status, monkeypatch):
    calls = []
    monkeypatch.setattr("app.infrastructure.gemini.sleep", lambda _: None)

    def handle(request):
        calls.append(request)
        if len(calls) == 1:
            return httpx.Response(status)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "finishReason": "STOP",
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "status": "single",
                                            "currency": "USD",
                                            "type": "expense",
                                            "amount": "5.00",
                                            "category": "Food",
                                            "date": "2026-12-07",
                                            "description": "Coffee",
                                        }
                                    )
                                }
                            ]
                        },
                    }
                ]
            },
        )

    result = GeminiClient(settings(), httpx.MockTransport(handle)).generate(
        "instruction", "input", ModelResult
    )
    assert result.amount == "5.00" and len(calls) == 2
    assert calls[0].content == calls[1].content
    assert calls[1].extensions["timeout"]["read"] <= calls[0].extensions["timeout"]["read"]


@pytest.mark.parametrize("status", [400, 401, 403, 500])
def test_other_failures_do_not_retry(status):
    calls = []

    def handle(request):
        calls.append(request)
        return httpx.Response(status)

    with pytest.raises(AppError):
        GeminiClient(settings(), httpx.MockTransport(handle)).generate(
            "instruction", "input", ModelResult
        )
    assert len(calls) == 1


@pytest.mark.parametrize("retry_after", ["10", "Wed, 09 Dec 2026 12:00:00 GMT", "nan", "-1"])
def test_retry_after_is_not_shortened_or_exceeded(retry_after, monkeypatch):
    calls = []
    monkeypatch.setattr(
        "app.infrastructure.gemini.sleep", lambda _: pytest.fail("Must not wait or retry")
    )

    def handle(request):
        calls.append(request)
        return httpx.Response(429, headers={"Retry-After": retry_after})

    with pytest.raises(AppError):
        GeminiClient(settings(), httpx.MockTransport(handle)).generate(
            "instruction", "input", ModelResult
        )
    assert len(calls) == 1


def test_elapsed_timeout_budget_prevents_retry(monkeypatch):
    clock = [0.0]
    calls = []
    monkeypatch.setattr("app.infrastructure.gemini.monotonic", lambda: clock[0])
    monkeypatch.setattr(
        "app.infrastructure.gemini.sleep", lambda _: pytest.fail("Budget exhausted")
    )

    def handle(request):
        calls.append(request)
        clock[0] = 5.0
        return httpx.Response(503)

    with pytest.raises(AppError):
        GeminiClient(settings(), httpx.MockTransport(handle)).generate(
            "instruction", "input", ModelResult
        )
    assert len(calls) == 1


def test_persistent_temporary_failure_stops_after_three_attempts(monkeypatch):
    calls = []
    monkeypatch.setattr("app.infrastructure.gemini.sleep", lambda _: None)

    def handle(request):
        calls.append(request)
        return httpx.Response(503)

    with pytest.raises(AppError):
        GeminiClient(settings(), httpx.MockTransport(handle)).generate(
            "instruction", "input", ModelResult
        )
    assert len(calls) == 3


def test_backoff_increases_and_honors_the_request_budget(monkeypatch):
    delays = []
    monkeypatch.setattr("app.infrastructure.gemini.uniform", lambda *_: 0)
    monkeypatch.setattr("app.infrastructure.gemini.sleep", delays.append)
    with pytest.raises(AppError):
        GeminiClient(settings(), httpx.MockTransport(lambda _: httpx.Response(503))).generate(
            "instruction", "input", ModelResult
        )
    assert delays == [1, 2]
