from sqlalchemy.orm import Session

from app.assistant.contracts import AnswerReview
from app.assistant.tools import money
from app.drafts.contracts import ModelResult
from app.infrastructure.deps import get_client
from scripts.seed_reference import seed_reference


class FinanceModel:
    def __init__(self):
        self.inputs = []

    def review_assistant(self, data, **options):
        self.inputs.append(str(data))
        return AnswerReview(
            approved=True,
            scope_supported=True,
            facts_match_question=True,
            retry_message="Please try again.",
            fallback_template=data["fallback_template"],
            refusal="I can only analyse your recorded transactions.",
        )

    def turn(self, prompt, contents, tools, **kwargs):
        self.inputs.append(str(contents))
        if "functionResponse" not in contents[-1]["parts"][0]:
            return {
                "role": "model",
                "parts": [{"functionCall": {"name": "get_totals", "args": {"period": "2026-10"}}}],
            }
        result = contents[-1]["parts"][0]["functionResponse"]["response"]
        return {
            "role": "model",
            "parts": [
                {"text": f"In October 2026, your recorded balance was {money(result['balance'])}."}
            ],
        }

    def parse(self, text, today):
        return ModelResult.model_validate(
            {
                "status": "single",
                "currency": "USD",
                "type": "expense",
                "amount": "0.01",
                "category": "Food",
                "date": "2026-10-31",
                "description": "Coffee",
            }
        )


def snapshot(client, income, expenses, balance, count):
    transactions = client.get(
        "/api/v1/transactions",
        params={"page": 1, "date_from": "2026-10-01", "date_to": "2026-10-31"},
    ).json()
    dashboard = client.get("/api/v1/dashboard?month=2026-10").json()
    assistant = client.post(
        "/api/v1/assistant",
        json={"question": "Summarise my October 2026 finances", "period": "2026-12"},
    ).json()
    assert transactions["total"] == dashboard["total_transactions"] == count
    assert transactions["total_income"] == dashboard["total_income"] == income
    assert transactions["total_expenses"] == dashboard["total_expenses"] == expenses
    assert dashboard["balance"] == balance
    assert assistant["status"] == "answered"
    result = assistant["data_used"]["tools"][0]["result"]
    assert {key: result[key] for key in ("total_income", "total_expenses", "balance")} == {
        "total_income": income,
        "total_expenses": expenses,
        "balance": balance,
    }
    return assistant


def test_manual_and_ai_crud_keep_all_views_consistent_and_old_answers_immutable(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    model = FinanceModel()
    client.app.dependency_overrides[get_client] = lambda: model
    baseline = snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    created = client.post(
        "/api/v1/transactions",
        json={
            "type": "income",
            "amount": "100.25",
            "category": "Other income",
            "description": "Private invoice description",
            "date": "2026-10-31",
        },
    )
    assert created.status_code == 201
    item = created.json()
    snapshot(client, "3100.25", "1350.50", "1749.75", 6)
    assert (
        client.patch(
            created.headers["location"],
            json={"type": "expense", "category": "Food", "expected_version": item["version"]},
        ).status_code
        == 200
    )
    snapshot(client, "3000.00", "1450.75", "1549.25", 6)
    assert (
        client.delete(
            created.headers["location"],
            params={"expected_version": client.get(created.headers["location"]).json()["version"]},
        ).status_code
        == 204
    )
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    parsed = client.post("/api/v1/ai/parse", json={"text": "Coffee one cent on October 31"})
    assert parsed.status_code == 200
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    confirmed = client.post("/api/v1/ai/confirm", json=parsed.json()["draft"])
    assert confirmed.status_code == 201 and confirmed.json()["source"] == "ai"
    snapshot(client, "3000.00", "1350.51", "1649.49", 6)
    assert (
        client.delete(
            confirmed.headers["location"], params={"expected_version": confirmed.json()["version"]}
        ).status_code
        == 204
    )
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    assert baseline["data_used"]["tools"][0]["result"]["total_expenses"] == "1350.50"
    provider_input = " ".join(model.inputs)
    assert "Private invoice description" not in provider_input
    assert item["id"] not in provider_input
    assert "created_at" not in provider_input
