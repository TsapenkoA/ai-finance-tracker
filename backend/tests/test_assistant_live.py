import os
from datetime import date

import pytest
from sqlalchemy.orm import Session

from app.ai.client import GeminiClient
from app.ai.routes import get_client
from app.ai.schemas import current_date
from app.core.config import Settings
from scripts.seed_reference import seed_reference

pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_GEMINI_LIVE") != "1",
    reason="Set RUN_GEMINI_LIVE=1 to run real Gemini assistant checks.",
)


@pytest.mark.parametrize(
    "question, expected",
    [
        ("Where did most of my money go in October 2026?", ["Housing", "$800.00"]),
        ("How much did I spend on Food in October 2026?", ["Food", "$420.00"]),
        (
            "Compare my expenses in October 2026 with September 2026",
            ["$1,350.50", "$1,200.00", "$150.50", "12.5%"],
        ),
        ("Який мій баланс за жовтень 2026 року?", ["баланс", "$1,649.50"]),
    ],
)
def test_real_assistant_uses_reference_facts(client, pg_engine, question, expected):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    client.app.dependency_overrides[get_client] = lambda: GeminiClient(Settings())
    client.app.dependency_overrides[current_date] = lambda: date(2026, 12, 3)
    response = client.post(
        "/api/v1/assistant", json={"question": question, "period": "2026-12"}
    )
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "answered", result["answer"]
    assert result["period"] == "2026-10"
    for text in expected:
        assert text.lower() in result["answer"].lower()
    assert (
        result["data_used"]["dashboard"]
        == client.get("/api/v1/dashboard?month=2026-10").json()
    )
    assert result["data_used"]["facts"]
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 8
