from datetime import date

import pytest

from app.ai.client import GeminiClient
from app.ai.routes import get_client
from app.ai.schemas import ModelResult, current_date
from app.core.config import Settings

RESULT = {
    "status": "single",
    "currency": "USD",
    "type": "expense",
    "amount": "5.00",
    "category": "Food",
    "date": "2026-12-02",
    "description": "Coffee",
}


def test_parse_cancel_and_confirm_have_separate_database_effects(client):
    class StubGemini:
        def parse(self, text, today):
            assert today == date(2026, 12, 2)
            return ModelResult.model_validate(RESULT)

    client.app.dependency_overrides[get_client] = StubGemini
    client.app.dependency_overrides[current_date] = lambda: date(2026, 12, 2)
    for _ in range(2):
        parsed = client.post("/api/v1/ai/parse", json={"text": "Bought coffee for $5"})
        assert parsed.status_code == 200
        assert (
            client.get("/api/v1/transactions", params={"page": 1}).json()["total"] == 0
        )
    draft = parsed.json()["draft"] | {"amount": "7.25", "description": "Edited coffee"}
    confirmed = client.post("/api/v1/ai/confirm", json=draft)
    assert confirmed.status_code == 201
    item = confirmed.json()
    assert item["source"] == "ai"
    assert item["amount"] == "7.25"
    assert item["description"] == "Edited coffee"
    assert client.get(confirmed.headers["location"]).json() == item
    edited = client.patch(
        confirmed.headers["location"], json={"description": "Coffee again"}
    )
    assert edited.json()["source"] == "ai"
    result = client.get("/api/v1/transactions", params={"page": 1, "q": "again"}).json()
    assert result["total"] == 1 and result["total_expenses"] == "7.25"
    dashboard = client.get("/api/v1/dashboard", params={"month": "2026-12"}).json()
    assert dashboard["total_expenses"] == "7.25"


@pytest.mark.parametrize(
    "changes",
    [
        {"amount": None},
        {"amount": "1.001"},
        {"source": "manual"},
        {"category": "Salary"},
    ],
)
def test_invalid_confirm_does_not_write(client, changes):
    payload = {
        key: value for key, value in RESULT.items() if key not in ("status", "currency")
    }
    response = client.post("/api/v1/ai/confirm", json=payload | changes)
    assert response.status_code == 422
    assert client.get("/api/v1/transactions", params={"page": 1}).json()["total"] == 0


def test_manual_entry_works_when_ai_is_unavailable(client):
    client.app.dependency_overrides[get_client] = lambda: GeminiClient(
        Settings(_env_file=None)
    )
    response = client.post("/api/v1/ai/parse", json={"text": "Coffee $5"})
    assert response.status_code == 503
    payload = {
        key: value for key, value in RESULT.items() if key not in ("status", "currency")
    }
    assert (
        client.post("/api/v1/transactions", json=payload).json()["source"] == "manual"
    )


def test_parse_receives_the_browser_calendar_context(client, monkeypatch):
    from datetime import UTC, datetime
    from app.ai import schemas

    class FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 31, 23, 30, tzinfo=UTC).astimezone(tz)

    class Model:
        def parse(self, text, today):
            assert today == date(2027, 1, 1)
            return ModelResult.model_validate(RESULT | {"date": None})

    monkeypatch.setattr(schemas, "datetime", FrozenDateTime)
    client.app.dependency_overrides[get_client] = Model
    response = client.post("/api/v1/ai/parse", json={"text": "Bought coffee today for $5"}, headers={"X-Timezone-Offset": "60"})
    assert response.status_code == 200
    assert response.json()["draft"]["date"] == "2027-01-01"
    preflight = client.options("/api/v1/ai/parse", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-timezone-offset,content-type"})
    assert preflight.status_code == 200
    assert "x-timezone-offset" in preflight.headers["access-control-allow-headers"].lower()
