from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.infrastructure.config import Settings
from app.infrastructure.database import get_session
from app.main import create_app


@pytest.fixture
def validation_client(monkeypatch):
    monkeypatch.setattr("app.main.create_engine", lambda *args, **kwargs: MagicMock())
    app = create_app(Settings(_env_file=None))
    session = MagicMock()
    app.dependency_overrides[get_session] = lambda: session
    with TestClient(app) as client:
        yield client
    session.begin.assert_not_called()


@pytest.mark.parametrize(
    "params, field",
    [
        ({"date_from": "2026-02-30"}, "date_from"),
        ({"date_to": "2026-10-01T12:00:00"}, "date_to"),
        ({"date_from": "2026-10-02", "date_to": "2026-10-01"}, "date_to"),
        ({"type": "income", "category": "Food"}, "category"),
        ({"limit": 0}, "limit"),
    ],
)
def test_query_errors_identify_the_input_field(validation_client, params, field):
    response = validation_client.get("/api/v1/transactions", params=params)
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
    assert response.json()["fields"][0]["field"] == field


def test_body_errors_do_not_echo_input_values(validation_client):
    response = validation_client.post(
        "/api/v1/transactions",
        json={"type": "expense", "amount": "private invalid input", "description": "Coffee"},
    )
    assert response.status_code == 422
    assert response.json()["fields"][0]["field"] == "amount"
    assert "private invalid input" not in response.text


def test_unknown_routes_use_the_common_error_format(validation_client):
    response = validation_client.get("/api/v1/missing")
    assert response.status_code == 404
    assert response.json() == {"code": "not_found", "message": "Not Found", "fields": []}
