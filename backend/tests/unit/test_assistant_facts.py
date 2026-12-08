import pytest
from pydantic import ValidationError

from app.ai.assistant_facts import (
    ENGLISH,
    local_templates,
    period_label,
    NEW_EXPENSES,
    normalize_language,
)
from app.ai.assistant_schemas import (
    AssistantRequest,
    QuestionPlan,
)


@pytest.mark.parametrize(
    "data",
    [
        {"question": " "},
        {"question": "x" * 501},
        {"question": "Balance?", "period": "2026-13"},
        {"question": "Balance?", "sql": "SELECT 1"},
    ],
)
def test_invalid_questions_and_unexpected_fields_are_rejected(data):
    with pytest.raises(ValidationError):
        AssistantRequest.model_validate(data)


def test_question_plan_limits_intents_periods_and_categories():
    payload = {
        "intent": "category",
        "comparison_metric": None,
        "month": "2026-10",
        "compare_to": None,
        "category": "Food",
        "language": "en",
    }
    assert QuestionPlan.model_validate(payload).language == "en"
    for changes in [
        {"intent": "execute_sql"},
        {"comparison_metric": "profit"},
        {"templates": ENGLISH},
        {"month": "2026-99"},
        {"category": "Anything"},
    ]:
        with pytest.raises(ValidationError):
            QuestionPlan.model_validate(payload | changes)


@pytest.mark.parametrize(
    "language,expected",
    [
        ("de-DE", "Gesamter Zeitraum"),
        ("UK_ua", "весь час"),
        ("fr-CA", "Toute la période"),
        ("pt-BR", "Todo o período"),
    ],
)
def test_regional_languages_keep_localized_fallback_and_period(language, expected):
    base = normalize_language(language)
    assert local_templates(language) == local_templates(base)
    assert period_label("all", language) == expected
    assert NEW_EXPENSES[base] != "new"
