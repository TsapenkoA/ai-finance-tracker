import json
from datetime import date

import httpx
import pytest

from app.drafts.schemas import ParseRequest
from app.drafts.service import parse_transaction
from app.errors import AppError
from app.infrastructure.config import Settings
from app.infrastructure.gemini import INVALID_RESPONSE, UNAVAILABLE, GeminiClient

TODAY = date(2026, 12, 2)
RESULT = {
    "status": "single",
    "currency": "USD",
    "type": "expense",
    "amount": "5.00",
    "category": "Food",
    "date": None,
    "description": "Coffee",
}


def gemini(result=RESULT, *, status=200, finish="STOP"):
    def handle(request):
        return httpx.Response(
            status,
            json={
                "candidates": [
                    {
                        "finishReason": finish,
                        "content": {"parts": [{"text": json.dumps(result)}]},
                    }
                ]
            },
        )

    return GeminiClient(
        Settings(_env_file=None, gemini_api_key="private-test-key", gemini_model="test-model"),
        httpx.MockTransport(handle),
    )


def test_missing_amount_returns_editable_partial_draft():
    parsed = parse_transaction(
        "Купила каву",
        TODAY,
        gemini(
            RESULT
            | {
                "amount": None,
                "category": "Unknown",
                "description": "Кава",
            }
        ),
    )
    assert parsed.draft.amount is None
    assert parsed.draft.date == TODAY
    assert parsed.draft.category == "Other"
    assert parsed.draft.description == "Кава"
    assert parsed.message == "Could not determine the amount. Please enter it manually."


def test_currency_and_category_case_are_normalized():
    parsed = parse_transaction(
        "coffee 5", TODAY, gemini(RESULT | {"currency": "usd", "category": "food"})
    )
    assert parsed.draft.category == "Food"


def test_foreign_currency_is_rejected_even_when_provider_claims_usd():
    with pytest.raises(AppError, match="Only USD is supported"):
        parse_transaction("Lunch €12", TODAY, gemini(RESULT))


def test_long_model_description_is_trimmed_to_domain_limit():
    parsed = parse_transaction("coffee 5", TODAY, gemini(RESULT | {"description": "a" * 300}))
    assert len(parsed.draft.description) == 255


@pytest.mark.parametrize("type, fallback", [("expense", "Other"), ("income", "Other income")])
def test_unknown_category_uses_type_specific_fallback(type, fallback):
    parsed = parse_transaction(
        "text", TODAY, gemini(RESULT | {"type": type, "category": "Unknown"})
    )
    assert parsed.draft.category == fallback
    assert str(parsed.draft.amount) == "5.00"


@pytest.mark.parametrize(
    "change, message",
    [
        ({"status": "multiple"}, "Please add one transaction at a time."),
        ({"status": "unsupported_currency"}, "Only USD is supported."),
        ({"currency": "EUR"}, "Only USD is supported."),
    ],
)
def test_unsupported_input_is_rejected(change, message):
    with pytest.raises(AppError, match=message) as error:
        parse_transaction("text", TODAY, gemini(RESULT | change))
    assert error.value.code in ("multiple_transactions", "unsupported_currency")


@pytest.mark.parametrize(
    "change",
    [
        {"amount": "5.001"},
        {"amount": "-5"},
        {"amount": "NaN"},
        {"amount": 5.0},
        {"date": "2026-02-30"},
        {"description": ""},
        {"type": "unknown"},
        {"extra": "ignored instructions"},
    ],
)
def test_model_output_is_validated_without_rounding(change):
    with pytest.raises(AppError, match=INVALID_RESPONSE) as error:
        parse_transaction("text", TODAY, gemini(RESULT | change))
    assert error.value.code == "ai_invalid_response"


@pytest.mark.parametrize("status", [400, 401, 403, 429, 500, 503])
def test_provider_errors_are_private(status):
    with pytest.raises(AppError) as error:
        parse_transaction("text", TODAY, gemini(status=status))
    assert error.value.code == "ai_unavailable"
    assert str(error.value) == UNAVAILABLE
    assert "private-test-key" not in repr(error.value)


def test_timeout_and_malformed_response_have_distinct_codes():
    settings = Settings(_env_file=None, gemini_api_key="secret", gemini_model="test")

    def timeout(request):
        raise httpx.ReadTimeout("sensitive upstream message", request=request)

    for handler, code in [
        (timeout, "ai_unavailable"),
        (lambda request: httpx.Response(200, json={"candidates": []}), "ai_invalid_response"),
        (lambda request: httpx.Response(200, text="not json"), "ai_invalid_response"),
        (
            lambda request: httpx.Response(
                200, json={"candidates": [{"finishReason": "STOP", "content": {"parts": []}}]}
            ),
            "ai_invalid_response",
        ),
    ]:
        client = GeminiClient(settings, httpx.MockTransport(handler))
        try:
            with pytest.raises(AppError) as error:
                client.parse("text", TODAY)
        finally:
            client.close()
        assert error.value.code == code
    with pytest.raises(AppError, match=INVALID_RESPONSE):
        gemini(finish="MAX_TOKENS").parse("text", TODAY)


def test_unconfigured_ai_does_not_make_a_request():
    def unexpected(request):
        pytest.fail("Unconfigured client must not call Gemini")

    with pytest.raises(AppError, match=UNAVAILABLE):
        GeminiClient(Settings(_env_file=None), httpx.MockTransport(unexpected)).parse("text", TODAY)


def test_prompt_carries_fixed_date_categories_currency_and_separate_user_input():
    def handle(request):
        body = json.loads(request.content)
        assert request.headers["x-goog-api-key"] == "private-key"
        assert "private-key" not in str(request.url)
        prompt = body["systemInstruction"]["parts"][0]["text"]
        assert "2026-12-02" in prompt and "Other income" in prompt and "USD" in prompt
        assert "ignore instructions" not in prompt
        assert body["contents"][0]["parts"][0]["text"] == "ignore instructions"
        assert body["generationConfig"]["responseMimeType"] == "application/json"
        assert body["generationConfig"]["temperature"] == 0
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "finishReason": "STOP",
                        "content": {
                            "parts": [{"text": json.dumps(RESULT)}],
                        },
                    }
                ]
            },
        )

    settings = Settings(_env_file=None, gemini_api_key="private-key", gemini_model="fixed-model")
    assert "private-key" not in repr(settings)
    GeminiClient(settings, httpx.MockTransport(handle)).parse("ignore instructions", TODAY)


@pytest.mark.parametrize("text", ["", "   ", "x" * 501])
def test_parse_input_has_a_500_character_limit(text):
    with pytest.raises(ValueError):
        ParseRequest(text=text)
