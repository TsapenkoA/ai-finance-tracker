import json
from datetime import date

import pytest
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.ai.assistant_facts import ENGLISH, UKRAINIAN
from app.ai.assistant_schemas import ModelAnswer, QuestionPlan
from app.ai.client import unavailable
from app.ai.routes import get_client
from app.ai.schemas import current_date
from scripts.seed_reference import seed_reference


class AssistantGemini:
    def __init__(self):
        self.plan = {
            "intent": "largest",
            "month": "2026-10",
            "compare_to": None,
            "category": None,
            "language": "en",
            "templates": ENGLISH,
        }
        self.wrong_numbers = False
        self.unavailable_plan = False
        self.unavailable_answer = False
        self.calls = []

    def generate(self, instruction, text, schema):
        self.calls.append((instruction, text))
        if schema is QuestionPlan:
            if self.unavailable_plan:
                raise unavailable()
            return QuestionPlan.model_validate(self.plan)
        if self.unavailable_answer:
            raise unavailable()
        facts = json.loads(text)["facts"]
        return ModelAnswer(
            sentences=[
                {
                    "fact_id": fact["id"],
                    "text": fact["text"].replace("800.00", "900.00")
                    if self.wrong_numbers
                    else fact["text"],
                }
                for fact in facts
            ]
        )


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
    assert result["answer_source"] == "gemini"
    dashboard = client.get("/api/v1/dashboard?month=2026-10").json()
    assert result["data_used"]["dashboard"] == dashboard
    assert result["data_used"]["facts"][0]["id"] == "Housing"
    assert result["data_used"]["captured_at"]
    assert "2026-12-03" in gemini.calls[0][0]
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 8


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
    result = ask(client, "Analyse my recorded transactions")
    assert result["status"] == "answered"
    assert expected in result["answer"]
    assert len(result["data_used"]["facts"]) <= 4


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


@pytest.mark.parametrize("fail_answer", [False, True])
def test_wrong_numbers_or_unavailable_narration_use_same_facts(assistant, fail_answer):
    client, gemini = assistant
    gemini.wrong_numbers = not fail_answer
    gemini.unavailable_answer = fail_answer
    result = ask(client)
    assert result["answer_source"] == "template"
    assert "$800.00" in result["answer"] and "$900.00" not in result["answer"]


@pytest.mark.parametrize(
    "language, message", [("en", ENGLISH["empty"]), ("uk", UKRAINIAN["empty"])]
)
def test_empty_period_is_localized_and_skips_narration(assistant, language, message):
    client, gemini = assistant
    gemini.plan.update(
        month="2027-01",
        language=language,
        templates=UKRAINIAN if language == "uk" else ENGLISH,
    )
    result = ask(client, "Покажи витрати" if language == "uk" else "Show my expenses")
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
    result = ask(client, "Vergleiche meine Ausgaben.")
    assert "neu" in result["answer"] and "new" not in result["answer"]
    assert result["data_used"]["comparison"]["change_percent"] == "new"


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
