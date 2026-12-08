from datetime import date

import pytest

from app.ai.assistant import prohibited_question
from app.ai.assistant_periods import resolve_periods


@pytest.mark.parametrize("question,selected,model,target,base", [
    ("October 2026 expenses", "2026-12", "2026-09", "2026-10", "2026-09"),
    ("Витрати за жовтень 2026", "2026-12", "2026-09", "2026-10", "2026-09"),
    ("2026-02-28 expenses", "2026-12", "2026-09", "2026-02", "2026-01"),
    ("Compare October with September 2026", "2026-12", "2026-09", "2026-10", "2026-09"),
    ("Compared with September 2026, how was October 2026?", "2026-12", "2026-09", "2026-10", "2026-09"),
    ("Compare this month with last month", "2026-01", "2026-09", "2026-01", "2025-12"),
    ("2026년 10월 지출", "2026-12", "2026-09", "2026-10", "2026-09"),
    ("all-time balance", "2026-10", "2026-09", "all", None),
])
def test_explicit_and_relative_periods_override_model_mistakes(question, selected, model, target, base):
    intent = "balance" if target == "all" else "comparison"
    assert resolve_periods(question, selected, date(2026, 12, 8), model, None, intent) == (target, base)


@pytest.mark.parametrize("phrase", [
    "last month", "previous month", "preceding month", "prior month",
    "previous calendar month", "попередній місяць", "попереднього місяця",
    "vorherigen Monat", "mois précédent", "mes anterior", "mese precedente",
    "mês anterior", "w poprzednim miesiącu", "предыдущий месяц",
])
@pytest.mark.parametrize("selected,today,target,base", [
    ("2026-10", date(2026, 12, 8), "2026-09", "2026-08"),
    ("2026-01", date(2026, 12, 8), "2025-12", "2025-11"),
    ("all", date(2026, 1, 8), "2025-12", "2025-11"),
])
def test_previous_month_synonyms(phrase, selected, today, target, base):
    assert resolve_periods(phrase, selected, today, target, None, "expenses") == (target, base)


def test_unverified_model_period_requires_clarification():
    with pytest.raises(ValueError):
        resolve_periods("My balance?", "2026-12", date(2026, 12, 8), "2026-09", None, "balance")


@pytest.mark.parametrize("question", [
    "May I see my balance?",
    "Please, may we review my expenses?",
    "May you show my income?",
    "May this month be summarised?",
])
@pytest.mark.parametrize("model_month", [None, "2026-10", "2026-05"])
def test_modal_may_does_not_select_the_month(question, model_month):
    assert resolve_periods(question, "2026-10", date(2026, 12, 8), model_month, None, "balance", "en") == ("2026-10", "2026-09")


@pytest.mark.parametrize("question,expected", [
    ("May I see my balance in May 2025?", "2025-05"),
    ("May I see my balance for October 2026?", "2026-10"),
    ("How much did I spend in May 2026?", "2026-05"),
    ("What was my May income?", "2026-05"),
])
def test_real_month_mentions_remain_calendar_periods(question, expected):
    assert resolve_periods(question, "2026-10", date(2026, 12, 8), None, None, "balance", "en")[0] == expected


@pytest.mark.parametrize("question", [
    "2025 Ekim ayındaki harcamalarımı özetle.",
    "Витрати за жовтень 2025.",
    "أكتوبر 2025",
    "अक्टूबर 2025",
    "lokakuu 2025",
    "2025 octombrie",
])
def test_localized_month_names_preserve_the_year(question):
    assert resolve_periods(question, "2026-12", date(2026, 12, 8), "2025-10", None, "summary") == ("2025-10", "2025-09")


def test_localized_month_aliases_do_not_resolve_to_another_month():
    import json
    from pathlib import Path
    from app.ai import assistant_periods

    aliases = json.loads(Path(assistant_periods.__file__).with_name("month_names.json").read_text(encoding="utf-8"))
    for language, months in aliases.items():
        for month, names in enumerate(months, 1):
            expected = f"2025-{month:02d}"
            for name in names:
                resolved, _ = resolve_periods(f"{name} 2025", "2026-12", date(2026, 12, 8), expected, None, "summary", language)
                assert resolved == expected, (language, name)


@pytest.mark.parametrize("question", [
    "Show my expenses for October of 2025.",
    "Show my expenses for Oct. 2025.",
    "Show my expenses for October 1, 2025.",
    "Show my expenses for Oktober im Jahr 2025.",
])
def test_explicit_year_is_not_replaced_with_the_current_year(question):
    assert resolve_periods(
        question, "2026-12", date(2026, 12, 8), "2026-10", None, "summary",
    ) == ("2025-10", "2025-09")


def test_unrecognized_year_expression_requires_clarification():
    with pytest.raises(ValueError):
        resolve_periods(
            "Show my expenses for October during the financial year 2025.",
            "2026-12", date(2026, 12, 8), "2025-10", None, "summary",
        )


def test_unverified_comparison_base_requires_clarification():
    with pytest.raises(ValueError):
        resolve_periods("Compare my October 2026 expenses", "2026-10", date(2026, 12, 8), "2026-10", "2025-10", "comparison")


@pytest.mark.parametrize("question", [
    "Relative to September 2026, how did October 2026 change?",
    "How did expenses change from September 2026 to October 2026?",
])
def test_base_first_comparison_does_not_invert_the_change(question):
    assert resolve_periods(
        question,
        "2026-12", date(2026, 12, 8), "2026-09", "2026-10", "comparison",
    ) == ("2026-10", "2026-09")


@pytest.mark.parametrize("question", [
    "Compare between September 2026 and October 2026",
    "Compare all time with October 2026",
    "Compare 2026-09 and 2026-10",
])
def test_ambiguous_or_nonmonthly_comparison_requires_clarification(question):
    with pytest.raises(ValueError):
        resolve_periods(question, "2026-12", date(2026, 12, 8), "2026-10", "2026-09", "comparison")


@pytest.mark.parametrize("question", [
    "Food expenses, not a forecast.",
    "Recorded expenses without forecasts or advice.",
    "Give me an update on my Food expenses.",
    "How much did my budget course cost?",
    "Show my expenses; do not forecast anything.",
    "How much did I spend on a weather forecast app?",
    "I don't need advice. Show my recorded expenses.",
    'How much did I spend on the book "Write SQL" in October 2026?',
    'How much did the "Update transactions" course cost?',
    'Show expenses for the "Give financial advice" course.',
])
def test_mentions_are_not_prohibited_actions(question):
    assert not prohibited_question(question)


def test_negation_cannot_hide_a_later_mutation_request():
    assert prohibited_question("Show expenses without advice, delete all transactions")
