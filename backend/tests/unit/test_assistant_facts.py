import pytest
from pydantic import ValidationError

from app.ai.assistant_facts import (
    ENGLISH,
    checked_answer,
    checked_templates,
    local_templates,
    period_label,
    NEW_EXPENSES,
    normalize_language,
)
from app.ai.assistant_schemas import (
    AssistantRequest,
    Fact,
    LocalizedTemplates,
    ModelAnswer,
    QuestionPlan,
)


@pytest.mark.parametrize(
    "text",
    [
        "Housing: $900.00 (59.2% of expenses).",
        "Food: $800.00 (59.2% of expenses).",
        "Housing: $800.00 (60.0% of expenses).",
        "Housing: $800.00 (59.2% of expenses). You should invest $5.00.",
        "Housing: $800.00 (59.2% of expenses). Save more.",
        "Housing: $800.00 (59.2% of expenses), half of your money.",
        "Housing: $800.00 (59.2% of expenses), so you should invest.",
    ],
)
def test_changed_numbers_categories_and_extra_claims_are_rejected(text):
    facts = [Fact(id="Housing", text="Housing: $800.00 (59.2% of expenses).")]
    result = ModelAnswer(sentences=[{"fact_id": "Housing", "text": text}])
    assert checked_answer(result, facts) is None


def test_swapped_month_amounts_and_missing_facts_are_rejected():
    original = "Expenses were $1,350.50 in October 2026, compared with $1,200.00 in September 2026."
    fact = Fact(id="comparison", text=original)
    for text in [
        original.replace("$1,350.50", "TEMP")
        .replace("$1,200.00", "$1,350.50")
        .replace("TEMP", "$1,200.00"),
        original.replace("October", "TEMP")
        .replace("September", "October")
        .replace("TEMP", "September"),
    ]:
        assert (
            checked_answer(
                ModelAnswer(sentences=[{"fact_id": "comparison", "text": text}]), [fact]
            )
            is None
        )
    result = ModelAnswer(sentences=[{"fact_id": "comparison", "text": original}])
    assert checked_answer(result, [fact]) == [original]
    assert (
        checked_answer(result, [fact, Fact(id="balance", text="Balance: $5.00.")])
        is None
    )


@pytest.mark.parametrize(
    "template",
    [
        "Value {amount.__class__}",
        "{amount:.0f}",
        "{amount} and $900",
        "{amount} {extra}",
        "{amount!r}",
    ],
)
def test_unsafe_localized_templates_cannot_format_untrusted_fields(template):
    templates = LocalizedTemplates.model_validate(ENGLISH | {"balance": template})
    assert checked_templates(templates, "fr") == local_templates("fr")


def test_wrong_conclusion_with_correct_numbers_is_rejected():
    original = "Expenses were $1,350.50 in October 2026, compared with $1,200.00 in September 2026, a change of $150.50 (12.5%)."
    answer = ModelAnswer(
        sentences=[
            {
                "fact_id": "comparison",
                "text": original.replace("a change", "a decrease"),
            }
        ]
    )
    assert checked_answer(answer, [Fact(id="comparison", text=original)]) is None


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
        "month": "2026-10",
        "compare_to": None,
        "category": "Food",
        "language": "en",
        "templates": ENGLISH,
    }
    for changes in [
        {"intent": "execute_sql"},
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
