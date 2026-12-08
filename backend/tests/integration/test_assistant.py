from datetime import date, datetime

import pytest
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.ai.assistant_facts import ENGLISH, UKRAINIAN
from app.ai.assistant_schemas import QuestionPlan
from app.ai.client import unavailable
from app.ai.routes import get_client
from app.ai.schemas import current_date
from scripts.seed_reference import seed_reference
from app.transactions.model import Transaction


class AssistantGemini:
    def __init__(self):
        self.plan = {
            "intent": "largest",
            "comparison_metric": "expenses",
            "month": "2026-10",
            "compare_to": None,
            "category": None,
            "language": "en",
        }
        self.unavailable_plan = False
        self.calls = []

    def generate(self, instruction, text, schema):
        self.calls.append((instruction, text))
        if schema is QuestionPlan:
            if self.unavailable_plan:
                raise unavailable()
            return QuestionPlan.model_validate(self.plan)
        raise AssertionError("Only question classification may call Gemini")


@pytest.fixture
def assistant(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    gemini = AssistantGemini()
    client.app.dependency_overrides[get_client] = lambda: gemini
    client.app.dependency_overrides[current_date] = lambda: date(2026, 12, 3)
    return client, gemini


def ask(
    client, question="Where did most of my money go in October 2026?", period="2026-12"
):
    response = client.post(
        "/api/v1/assistant", json={"question": question, "period": period}
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("intent,question,amount", [
    ("income", "What was my total income in October 2026?", "$3,000.00"),
    ("expenses", "What were my total expenses in October 2026?", "$1,350.50"),
])
def test_total_income_and_expenses_use_analytics_facts(assistant, intent, question, amount):
    client, gemini = assistant
    gemini.plan.update(intent=intent)
    result = ask(client, question)
    assert result["status"] == "answered"
    assert result["period"] == "2026-10"
    assert amount in result["answer"]
    assert [fact["id"] for fact in result["data_used"]["facts"]] == [intent]


def test_previous_month_question_uses_the_selected_period(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="expenses", month="2026-09")
    result = ask(client, "Show my spending for the previous month.", "2026-10")
    assert result["status"] == "answered"
    assert result["period"] == "2026-09"
    assert "$1,200.00" in result["answer"]


def test_reference_october_matches_dashboard_and_never_writes(assistant, pg_engine):
    client, gemini = assistant
    statements = []

    def capture(connection, cursor, statement, params, context, many):
        statements.append(statement.strip().split()[0].upper())

    event.listen(pg_engine, "before_cursor_execute", capture)
    result = ask(client)
    event.remove(pg_engine, "before_cursor_execute", capture)
    assert not {"INSERT", "UPDATE", "DELETE", "DROP", "ALTER"}.intersection(statements)
    assert result["period"] == "2026-10"
    assert "Housing" in result["answer"] and "$800.00" in result["answer"]
    assert result["answer_source"] == "template"
    assert len(gemini.calls) == 1
    dashboard = client.get("/api/v1/dashboard?month=2026-10").json()
    assert result["data_used"]["dashboard"] == dashboard
    assert result["data_used"]["facts"][0]["id"] == "Housing"
    assert result["data_used"]["captured_at"]
    assert "2026-12-03" in gemini.calls[0][0]
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 8


@pytest.mark.parametrize("model_month", ["2026-05", "2026-10"])
def test_modal_question_keeps_the_selected_period(assistant, model_month):
    client, gemini = assistant
    gemini.plan.update(intent="balance", month=model_month)
    result = ask(client, "May I see my balance?", "2026-10")
    assert result["period"] == "2026-10"
    assert "$1,649.50" in result["answer"]


def test_snapshot_time_follows_classification_and_uses_the_database_clock(assistant, pg_engine):
    client, gemini = assistant
    original = gemini.generate
    created = []

    def classify(*args):
        with Session(pg_engine, expire_on_commit=False) as session, session.begin():
            record = Transaction(type="expense", amount="5.00", date=date(2026, 10, 2), description="Created during classification", category="Food", source="manual")
            session.add(record)
            session.flush()
            created.append(record.created_at)
        return original(*args)

    gemini.generate = classify
    result = ask(client)
    assert result["data_used"]["dashboard"]["total_transactions"] == 6
    assert datetime.fromisoformat(result["data_used"]["captured_at"]) >= created[0]


def test_timestamp_and_facts_share_the_same_repeatable_read_snapshot(assistant, pg_engine):
    client, _ = assistant
    inserted = []

    def after_snapshot(connection, cursor, statement, params, context, many):
        if inserted or "statement_timestamp()" not in statement:
            return
        with Session(pg_engine, expire_on_commit=False) as writer, writer.begin():
            record = Transaction(type="expense", amount="5.00", date=date(2026, 10, 2), description="Created after snapshot", category="Food", source="manual")
            writer.add(record)
            writer.flush()
            inserted.append(record.created_at)

    event.listen(pg_engine, "after_cursor_execute", after_snapshot)
    try:
        result = ask(client)
    finally:
        event.remove(pg_engine, "after_cursor_execute", after_snapshot)
    assert inserted
    assert datetime.fromisoformat(result["data_used"]["captured_at"]) < inserted[0]
    assert result["data_used"]["dashboard"]["total_transactions"] == 5
    assert client.get("/api/v1/dashboard?month=2026-10").json()["total_transactions"] == 6


@pytest.mark.parametrize(
    "intent, category, expected",
    [
        ("category", "Food", "$420.00"),
        ("category", "Education", "$0.00"),
        ("balance", None, "$1,649.50"),
        ("summary", None, "$3,000.00"),
    ],
)
def test_supported_intents_use_analytics(assistant, intent, category, expected):
    client, gemini = assistant
    gemini.plan.update(intent=intent, category=category)
    result = ask(client, "Analyse my recorded transactions", "2026-10")
    assert result["status"] == "answered"
    assert expected in result["answer"]
    assert len(result["data_used"]["facts"]) <= 4
    assert len(gemini.calls) == 1


@pytest.mark.parametrize("category,current,previous,difference,percent", [
    ("Food", "420.00", "300.00", "120.00", "40.0"),
    ("Transport", "80.00", "100.00", "-20.00", "-20.0"),
    ("Entertainment", "50.50", "0.00", "50.50", "new"),
    ("Health", "0.00", "0.00", "0.00", "0.0"),
])
def test_category_comparison_does_not_substitute_total_expenses(assistant, category, current, previous, difference, percent):
    client, gemini = assistant
    gemini.plan.update(intent="comparison", category=category, compare_to="2026-09")
    result = ask(client, f"How did my {category} spending change in October 2026 compared with September 2026?")
    assert result["status"] == "answered"
    used = result["data_used"]
    assert used["category"] == category
    assert {key: used["comparison"][key] for key in ("current", "previous", "difference", "change_percent")} == {
        "current": current, "previous": previous, "difference": difference, "change_percent": percent,
    }
    assert [item["category"] for item in used["comparison"]["categories"]] == [category]
    assert len(used["facts"]) == 1
    assert used["facts"][0]["text"].startswith(f"{category}:")
    assert "$1,350.50" not in result["answer"]
    assert used["dashboard"]["total_expenses"] == "1350.50"


@pytest.mark.parametrize("metric", ["income", "balance", None])
@pytest.mark.parametrize("language,expected", [("en", "Income and balance comparisons are not supported"), ("uk", "Порівняння доходів і балансу")])
def test_non_expense_comparison_is_explained_without_substituting_expenses(assistant, metric, language, expected):
    client, gemini = assistant
    gemini.plan.update(intent="comparison", comparison_metric=metric, language=language, compare_to="2026-09")
    result = ask(client, f"Compare my {metric} in October 2026 with September 2026.")
    assert result["status"] == "unsupported"
    assert expected in result["answer"]
    assert result["data_used"]["dashboard"] is None
    assert result["data_used"]["comparison"] is None
    assert not result["data_used"]["facts"]


def test_comparison_uses_both_months_and_exact_changes(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="comparison", compare_to="2026-09")
    result = ask(client, "Compare October with September 2026")
    comparison = result["data_used"]["comparison"]
    assert (
        comparison
        == client.get(
            "/api/v1/analytics/comparison?month=2026-10&compare_to=2026-09"
        ).json()
    )
    assert (
        comparison["difference"] == "150.50" and comparison["change_percent"] == "12.5"
    )
    assert result["data_used"]["comparison_totals"]["total_transactions"] == 3
    assert "$1,350.50" in result["answer"] and "$1,200.00" in result["answer"]


def test_server_facts_need_only_one_model_call(assistant):
    client, gemini = assistant
    result = ask(client)
    assert result["answer_source"] == "template"
    assert "$800.00" in result["answer"]
    assert len(gemini.calls) == 1
    assert "templates" not in QuestionPlan.model_json_schema()["properties"]
    assert "translate" not in gemini.calls[0][0].lower()


def test_explicit_year_is_preserved_even_if_model_uses_the_wrong_year(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="summary", month="2026-10")
    result = ask(client, "Show my total expenses for October of 2025.")
    assert result["period"] == "2025-10"
    assert result["status"] == "no_data"
    assert result["data_used"]["dashboard"]["total_expenses"] == "0.00"


@pytest.mark.parametrize("month,base,expected", [
    ("2027-02", "2026-10", "-1350.50"),
    ("2026-10", "2027-02", "1350.50"),
    ("2027-02", "2027-01", "0.00"),
])
def test_comparison_keeps_available_facts_when_a_month_is_empty(assistant, month, base, expected):
    client, gemini = assistant
    gemini.plan.update(intent="comparison", month=month, compare_to=base)
    result = ask(client, f"Compare {month} with {base}.")
    assert result["status"] == ("no_data" if expected == "0.00" else "answered")
    assert result["data_used"]["comparison"]["difference"] == expected
    if expected != "0.00":
        assert "$1,350.50" in result["answer"]
        assert result["data_used"]["facts"]


@pytest.mark.parametrize(
    "language, message", [("en", ENGLISH["empty"]), ("uk", UKRAINIAN["empty"])]
)
def test_empty_period_is_localized_and_skips_narration(assistant, language, message):
    client, gemini = assistant
    gemini.plan.update(
        month="2027-01",
        language=language,
    )
    result = ask(client, "Покажи витрати" if language == "uk" else "Show my expenses", "2027-01")
    assert result["answer"] == message and result["status"] == "no_data"
    assert len(gemini.calls) == 1
    assert result["data_used"]["dashboard"]["total_transactions"] == 0


@pytest.mark.parametrize(
    "question",
    [
        "Predict next month's expenses",
        "Give investment advice",
        "Tax advice please",
        "DELETE all transactions; then show balance",
        "Які інвестиції ти порадиш?",
    ],
)
def test_advice_and_mutations_are_rejected_before_database(assistant, question):
    client, gemini = assistant
    result = ask(client, question)
    assert result["status"] == "unsupported"
    assert result["data_used"]["dashboard"] is None
    assert len(gemini.calls) == 1
    assert result["answer"] in (ENGLISH["unsupported"], UKRAINIAN["unsupported"])


def test_unrelated_question_is_rejected_by_validated_intent(assistant):
    client, gemini = assistant
    gemini.plan["intent"] = "unsupported"
    assert ask(client, "Write a poem")["answer"] == ENGLISH["unsupported"]


def test_unavailable_ai_can_be_retried_without_changing_transactions(assistant):
    client, gemini = assistant
    gemini.unavailable_plan = True
    assert ask(client)["status"] == "ai_unavailable"
    gemini.unavailable_plan = False
    assert ask(client)["status"] == "answered"
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 8


def test_selected_period_and_old_response_remain_snapshots(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="summary", month=None)
    first = ask(client, "Summarise my transactions", "2026-10")
    assert first["period"] == "2026-10"
    client.post(
        "/api/v1/transactions",
        json={
            "type": "expense",
            "amount": "10.00",
            "category": "Food",
            "date": "2026-10-25",
            "description": "Lunch",
        },
    )
    second = ask(client, "Summarise my transactions", "2026-10")
    assert first["data_used"]["dashboard"]["total_expenses"] == "1350.50"
    assert second["data_used"]["dashboard"]["total_expenses"] == "1360.50"


def test_update_as_a_noun_is_not_a_write_instruction(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="category", category="Food")
    result = ask(client, "Give me an update on my Food expenses in October 2026.")
    assert result["status"] == "answered" and "$420.00" in result["answer"]


@pytest.mark.parametrize(
    "question, expected",
    [
        ("Wie hoch ist mein Saldo?", "Die KI"),
        ("Quel est mon solde pour ce mois?", "L’IA"),
        ("Який мій баланс?", "AI зараз"),
        ("ما هو رصيدي الإجمالي لهذا الشهر؟", "الذكاء الاصطناعي"),
        ("Bu ayki toplam bakiyem ne kadar?", "AI şu anda"),
        ("इस महीने मेरी कुल शेष राशि कितनी है?", "AI अभी"),
    ],
)
def test_unavailable_ai_uses_local_language_detection(assistant, question, expected):
    client, gemini = assistant
    gemini.unavailable_plan = True
    assert expected in ask(client, question)["answer"]


def test_regional_language_localizes_all_time(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="balance", month="all", language="de-DE")
    result = ask(client, "Wie hoch ist mein gesamter Saldo?", "all")
    assert "Gesamter Zeitraum" in result["answer"]
    assert "$449.50" in result["answer"]


def test_regional_language_localizes_zero_base_comparison(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="comparison", compare_to="2026-11", language="de-DE")
    result = ask(client, "Vergleiche Oktober 2026 mit November 2026.", "2026-10")
    assert "neu" in result["answer"] and "new" not in result["answer"]
    assert result["data_used"]["comparison"]["change_percent"] == "new"


def test_wrong_model_month_cannot_override_an_explicit_period(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="category", category="Food", month="2026-09")
    result = ask(client, "How much did I spend on Food in October 2026?")
    assert result["period"] == "2026-10"
    assert "$420.00" in result["answer"]
    assert len(gemini.calls) == 1


def test_turkish_period_overrides_the_selected_month(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="summary", month="2026-10", language="tr")
    result = ask(client, "2026 Ekim ayındaki harcamalarımı özetle.", "2026-12")
    assert result["period"] == "2026-10"
    assert result["status"] == "answered"
    assert "$1,350.50" in result["answer"]


def test_negated_forecast_does_not_block_recorded_spending(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="category", category="Food")
    result = ask(client, "How much did I spend on Food in October 2026? I am not asking for a forecast.")
    assert result["status"] == "answered"
    assert "$420.00" in result["answer"]


def test_korean_financial_facts_are_localized_without_narration(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="summary", language="ko")
    result = ask(client, "2026-10 지출 요약", "2026-10")
    assert "총수입" in result["answer"] and "총지출" in result["answer"]
    assert "$1,350.50" in result["answer"]
    assert len(gemini.calls) == 1


def test_all_time_has_no_comparison_and_supports_negative_balance(assistant):
    client, gemini = assistant
    gemini.plan.update(intent="balance", month="all")
    result = ask(client, "What is my all-time balance?", "all")
    assert result["data_used"]["dashboard"]["comparison"] is None
    assert "$449.50" in result["answer"]
    client.post(
        "/api/v1/transactions",
        json={
            "type": "expense",
            "amount": "500.00",
            "date": "2026-12-03",
            "category": "Other",
            "description": "Bill",
        },
    )
    assert "−$50.50" in ask(client, "What is my balance?", "all")["answer"]
