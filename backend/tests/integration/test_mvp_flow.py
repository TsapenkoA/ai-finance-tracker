import json

from sqlalchemy.orm import Session

from app.ai.assistant_facts import ENGLISH
from app.ai.assistant_schemas import ModelAnswer, QuestionPlan
from app.ai.routes import get_client
from app.ai.schemas import ModelResult
from scripts.seed_reference import seed_reference


class FinanceModel:
    def __init__(self):
        self.inputs = []

    def generate(self, instruction, text, schema):
        self.inputs.append(text)
        if schema is QuestionPlan:
            return QuestionPlan.model_validate(
                {
                    "intent": "summary",
                    "month": "2026-10",
                    "compare_to": None,
                    "category": None,
                    "language": "en",
                    "templates": ENGLISH,
                }
            )
        return ModelAnswer(
            sentences=[
                {"fact_id": fact["id"], "text": fact["text"]}
                for fact in json.loads(text)["facts"]
            ]
        )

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
    assert assistant["data_used"]["dashboard"] == dashboard
    return assistant


def test_manual_and_ai_crud_keep_all_views_consistent_and_old_answers_immutable(
    client, pg_engine
):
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
            created.headers["location"], json={"type": "expense", "category": "Food"}
        ).status_code
        == 200
    )
    snapshot(client, "3000.00", "1450.75", "1549.25", 6)
    assert client.delete(created.headers["location"]).status_code == 204
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    parsed = client.post(
        "/api/v1/ai/parse", json={"text": "Coffee one cent on October 31"}
    )
    assert parsed.status_code == 200
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    confirmed = client.post("/api/v1/ai/confirm", json=parsed.json()["draft"])
    assert confirmed.status_code == 201 and confirmed.json()["source"] == "ai"
    snapshot(client, "3000.00", "1350.51", "1649.49", 6)
    assert client.delete(confirmed.headers["location"]).status_code == 204
    snapshot(client, "3000.00", "1350.50", "1649.50", 5)
    assert baseline["data_used"]["dashboard"]["total_expenses"] == "1350.50"
    provider_input = " ".join(model.inputs)
    assert "Private invoice description" not in provider_input
    assert item["id"] not in provider_input
    assert "created_at" not in provider_input
