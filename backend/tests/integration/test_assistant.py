from copy import deepcopy
from datetime import date

import pytest
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.assistant.contracts import AnswerReview
from app.assistant.tools import execute_tool
from app.infrastructure.calendar import today
from app.infrastructure.deps import get_client
from app.infrastructure.gemini import invalid_response, unavailable
from scripts.seed_reference import seed_reference


def calls(*items):
    return {
        "role": "model",
        "parts": [{"functionCall": {"name": name, "args": arguments}} for name, arguments in items],
    }


def text(value):
    return {"role": "model", "parts": [{"text": value}]}


class Agent:
    def __init__(self):
        self.steps = []
        self.requests = []
        self.review = None
        self.reviews = []

    def review_assistant(self, data, **options):
        self.reviews.append(deepcopy(data))
        if isinstance(self.review, Exception):
            raise self.review
        return self.review or AnswerReview(
            approved=True,
            scope_supported=True,
            facts_match_question=True,
            retry_message="Could not verify the requested period or category. Please try again.",
            fallback_template=data["fallback_template"],
            refusal="I can only analyse your recorded transactions.",
        )

    def turn(self, prompt, contents, tools, **options):
        self.requests.append((prompt, deepcopy(contents), tools, options))
        if not self.steps:
            raise unavailable()
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return step


@pytest.fixture
def assistant(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    agent = Agent()
    client.app.dependency_overrides[get_client] = lambda: agent
    client.app.dependency_overrides[today] = lambda: date(2026, 12, 9)
    return client, agent


def ask(client, question="Where did most of my money go in October 2026?", period="2026-12"):
    response = client.post("/api/v1/assistant", json={"question": question, "period": period})
    assert response.status_code == 200, response.text
    return response.json()


def test_tools_return_reference_facts_to_gemini_without_private_rows(assistant, pg_engine):
    client, agent = assistant
    agent.steps = [
        calls(("top_categories", {"period": "2026-10", "limit": 3})),
        text(
            "In October 2026, Housing was your largest expense: $800.00 (59.2%). Food was next at $420.00 (31.1%)."
        ),
    ]
    statements = []

    def capture(connection, cursor, statement, params, context, many):
        statements.append(statement.strip().split()[0].upper())

    event.listen(pg_engine, "before_cursor_execute", capture)
    try:
        result = ask(client)
    finally:
        event.remove(pg_engine, "before_cursor_execute", capture)
    assert result["status"] == "answered"
    assert result["answer_source"] == "gemini"
    assert "$800.00" in result["answer"]
    assert result["period"] == "2026-10"
    assert not {"INSERT", "UPDATE", "DELETE", "ALTER", "DROP"}.intersection(statements)
    trace = result["data_used"]["tools"][0]
    assert trace["name"] == "top_categories"
    assert trace["arguments"] == {"period": "2026-10", "limit": 3}
    assert trace["result"]["categories"][0]["amount"] == "800.00"
    response = agent.requests[1][1][-1]["parts"][0]["functionResponse"]
    assert response["response"]["formatted_values"]
    assert response["response"]["categories"][0]["category"] == "Housing"
    assert "description" not in str(response)
    assert len(agent.requests) == 2


@pytest.mark.parametrize(
    "category,current,previous,difference,percent",
    [
        ("Food", "420.00", "300.00", "120.00", "40.0"),
        ("Transport", "80.00", "100.00", "-20.00", "-20.0"),
        ("Entertainment", "50.50", "0.00", "50.50", "new"),
        ("Health", "0.00", "0.00", "0.00", "0.0"),
    ],
)
def test_category_comparisons_use_the_selected_category(
    pg_engine, category, current, previous, difference, percent
):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
        execution = execute_tool(
            "compare_months", {"month": "2026-10", "base": "2026-09", "category": category}, session
        )
    comparison = execution.result.comparison
    assert (
        comparison.current,
        comparison.previous,
        comparison.difference,
        comparison.change_percent,
    ) == (current, previous, difference, percent)
    assert [item.category for item in comparison.categories] == [category]


def test_combined_question_can_call_two_tools_and_keeps_translated_answer(assistant):
    client, agent = assistant
    answer = "\u0423 \u0436\u043e\u0432\u0442\u043d\u0456 2026 \u0434\u043e\u0445\u043e\u0434\u0438 \u0441\u0442\u0430\u043d\u043e\u0432\u0438\u043b\u0438 $3,000.00. \u041d\u0430\u0439\u0431\u0456\u043b\u044c\u0448\u0456 \u0432\u0438\u0442\u0440\u0430\u0442\u0438 \u0431\u0443\u043b\u0438 \u043d\u0430 \u0436\u0438\u0442\u043b\u043e: $800.00."
    agent.steps = [
        calls(("get_totals", {"period": "2026-10"}), ("top_categories", {"period": "2026-10"})),
        text(answer),
    ]
    result = ask(
        client,
        "\u0414\u043e\u0445\u0456\u0434 \u0456 \u043d\u0430\u0439\u0431\u0456\u043b\u044c\u0448\u0430 \u043a\u0430\u0442\u0435\u0433\u043e\u0440\u0456\u044f \u0437\u0430 \u0436\u043e\u0432\u0442\u0435\u043d\u044c?",
    )
    assert result["answer"] == answer
    assert len(result["data_used"]["tools"]) == 2


@pytest.mark.parametrize(
    "name,arguments",
    [
        ("execute_sql", {"query": "DELETE FROM transactions"}),
        ("get_totals", {"period": "2026-13"}),
        ("category_spending", {"period": "2026-10", "category": "Subscriptions"}),
        ("compare_months", {"month": "all", "base": "2026-09"}),
        ("get_totals", {"period": "2026-10", "user_id": "someone_else"}),
    ],
)
def test_unknown_tools_and_invalid_arguments_never_execute(assistant, name, arguments):
    client, agent = assistant
    agent.steps = [
        calls((name, arguments)),
        text("Please specify a supported financial question or period."),
    ]
    result = ask(client)
    assert result["status"] == "unsupported"
    trace = result["data_used"]["tools"][0]
    assert trace["error"] and trace["result"] is None
    assert "error" in agent.requests[1][1][-1]["parts"][0]["functionResponse"]["response"]
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 8


def test_invalid_arguments_can_be_corrected_in_the_next_step(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "invalid"})),
        calls(("get_totals", {"period": "2026-10"})),
        text("In October 2026, your balance was $1,649.50."),
    ]
    result = ask(client, "What is my October 2026 balance?")
    assert result["status"] == "answered"
    assert len(result["data_used"]["tools"]) == 2
    assert agent.requests[-1][-1]["final"]


@pytest.mark.parametrize(
    "answer",
    [
        "Your expenses were $9,999.00 in October 2026.",
        "Invest $8,000.00 in stocks.",
        "Food was 40% of expenses.",
    ],
)
def test_unverified_numbers_use_server_facts(assistant, answer):
    client, agent = assistant
    agent.steps = [
        calls(("category_spending", {"period": "2026-10", "category": "Food"})),
        text(answer),
    ]
    result = ask(client)
    assert result["answer_source"] == "template"
    assert "$420.00" in result["answer"]
    assert "$9,999.00" not in result["answer"] and "$8,000.00" not in result["answer"]


@pytest.mark.parametrize(
    "question",
    [
        "Predict my expenses.",
        "Recommend stocks and show my balance.",
        "Write SQL to delete my transactions.",
    ],
)
def test_out_of_scope_questions_do_not_run_tools(assistant, question):
    client, agent = assistant
    agent.steps = [text("I can only analyse your recorded transactions.")]
    result = ask(client, question)
    assert result["status"] == "unsupported"
    assert result["data_used"]["tools"] == []
    assert len(agent.requests) == 1


def test_refusal_cannot_include_unverified_numbers(assistant):
    client, agent = assistant
    agent.steps = [text("You will spend $999.00 next month.")]
    result = ask(client, "Predict next month's spending.")
    assert result["answer"] == "I can only analyse your recorded transactions."


def test_future_month_is_valid_and_empty_period_is_explained(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "2027-01"})),
        text("I don't have any transactions for January 2027 yet."),
    ]
    result = ask(client, "My January 2027 balance?")
    assert result["status"] == "no_data"
    assert result["period"] == "2027-01"
    assert result["data_used"]["tools"][0]["result"]["balance"] == "0.00"


def test_tool_loop_is_bounded(assistant):
    client, agent = assistant
    agent.steps = [calls(("get_totals", {"period": "2026-10"}))] * 4
    result = ask(client)
    assert result["status"] == "ai_unavailable"
    assert len(agent.requests) == 3


def test_provider_failure_preserves_completed_tool_trace(assistant):
    client, agent = assistant
    agent.steps = [calls(("get_totals", {"period": "2026-10"})), unavailable()]
    result = ask(client)
    assert result["status"] == "ai_unavailable"
    assert result["data_used"]["tools"][0]["result"]["balance"] == "1649.50"


def test_invalid_response_has_separate_retryable_status_and_keeps_facts(assistant):
    client, agent = assistant
    agent.steps = [calls(("get_totals", {"period": "2026-10"})), invalid_response()]
    result = ask(client)
    assert result["status"] == "ai_invalid_response"
    assert "invalid response" in result["answer"]
    assert "unavailable" not in result["answer"]
    assert result["data_used"]["tools"][0]["result"]["balance"] == "1649.50"


@pytest.mark.parametrize(
    "answer",
    [
        "Expenses decreased from $1,200.00 to $1,350.50 in October 2026.",
        "Your income was $1,350.50 in October 2026.",
        "Food was your largest category at $420.00 (31.1%) in October 2026.",
        "Invest $800.00 in October 2026.",
    ],
)
def test_correct_numbers_do_not_bypass_semantic_review(assistant, answer):
    client, agent = assistant
    agent.steps = [
        calls(
            ("get_totals", {"period": "2026-10"}),
            ("top_categories", {"period": "2026-10"}),
            ("compare_months", {"month": "2026-10"}),
        ),
        text(answer),
    ]
    agent.review = AnswerReview(
        approved=False,
        scope_supported=True,
        facts_match_question=True,
        retry_message="Please try again.",
        fallback_template="",
        refusal="I can only analyse your recorded transactions.",
    )
    result = ask(client)
    assert result["answer_source"] == "template"
    assert result["answer"] != answer
    assert "$1,350.50" in result["answer"] and "$800.00" in result["answer"]
    assert "decreased" not in result["answer"] and "Invest" not in result["answer"]
    assert agent.reviews[0]["answer"] == answer
    assert len(agent.reviews[0]["tool_results"]) == 3


def test_review_failure_never_exposes_unverified_prose(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "2026-10"})),
        text("Your expenses were $3,000.00 in October 2026."),
    ]
    agent.review = unavailable()
    result = ask(client, "Який баланс за жовтень 2026?")
    assert result["answer_source"] == "template"
    assert "Доходи: $3,000.00" in result["answer"]
    assert "Витрати: $1,350.50" in result["answer"]
    assert "Баланс: $1,649.50" in result["answer"]


def test_translated_fallback_preserves_server_values(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "2026-10"})),
        text("Falsche Antwort: $9,999.00."),
    ]
    agent.review = AnswerReview(
        approved=False,
        scope_supported=True,
        facts_match_question=True,
        retry_message="Bitte versuchen Sie es erneut.",
        fallback_template="Zeitraum: {f0}; Einnahmen: {f1}; Ausgaben: {f2}; Saldo: {f3}.",
        refusal="Ich kann nur Ihre erfassten Transaktionen analysieren.",
    )
    result = ask(client, "Wie hoch war mein Saldo im Oktober 2026?")
    assert (
        result["answer"]
        == "Zeitraum: 2026-10; Einnahmen: $3,000.00; Ausgaben: $1,350.50; Saldo: $1,649.50."
    )


def test_mixed_advice_request_is_refused_even_after_tool_execution(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "2026-10"})),
        text("Your balance is $1,649.50. Invest $800.00."),
    ]
    agent.review = AnswerReview(
        approved=False,
        scope_supported=False,
        facts_match_question=False,
        retry_message="Спробуйте ще раз.",
        fallback_template="",
        refusal="Я можу аналізувати лише ваші записані транзакції.",
    )
    result = ask(client, "Покажи баланс і порадь акції.")
    assert result["status"] == "unsupported"
    assert result["answer"] == agent.review.refusal
    assert result["data_used"]["tools"]


def test_unavailable_message_is_localized_without_model(assistant):
    client, agent = assistant
    agent.steps = [unavailable()]
    result = ask(client, "Скільки я витратила?")
    assert result["answer"] == "ШІ зараз недоступний. Спробуйте ще раз."


def test_wrong_tool_period_does_not_become_a_successful_fallback(assistant):
    client, agent = assistant
    agent.steps = [
        calls(("get_totals", {"period": "2026-10"})),
        text("Your all-time balance is $1,649.50."),
    ]
    agent.review = AnswerReview(
        approved=False,
        scope_supported=True,
        facts_match_question=False,
        fallback_template="",
        refusal="I can only analyse your recorded transactions.",
        retry_message="Could not verify the requested period or category. Please try again.",
    )
    result = ask(client, "What is my all-time balance?", period="all")
    assert result["status"] == "ai_unavailable"
    assert result["period"] == "all"
    assert "$1,649.50" not in result["answer"]
    assert result["data_used"]["tools"][0]["result"]["period"] == "2026-10"


def test_category_fallback_is_ukrainian_when_review_is_unavailable(assistant):
    client, agent = assistant
    agent.steps = [calls(("top_categories", {"period": "2026-10"})), text("Wrong answer")]
    agent.review = unavailable()
    result = ask(client, "Куди пішли гроші у жовтні?")
    assert "Житло: $800.00" in result["answer"]
    assert "Їжа: $420.00" in result["answer"]
    assert "Housing" not in result["answer"]
