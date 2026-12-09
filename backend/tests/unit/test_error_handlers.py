from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError, OperationalError, TimeoutError

from app.infrastructure.config import Settings
from app.main import create_app


@pytest.mark.parametrize(
    "error,status,code",
    [
        (
            OperationalError(
                "private-query", {"private": "private-value"}, OSError("private-password")
            ),
            503,
            "database_unavailable",
        ),
        (TimeoutError("private-pool-details"), 503, "database_unavailable"),
        (
            IntegrityError(
                "private-query", {"private": "private-value"}, ValueError("private-constraint")
            ),
            500,
            "internal_error",
        ),
        (RuntimeError("private-password"), 500, "internal_error"),
    ],
)
def test_error_responses_and_diagnostics_do_not_expose_private_data(
    monkeypatch, caplog, error, status, code
):
    monkeypatch.setattr("app.main.create_engine", lambda *args, **kwargs: MagicMock())
    app = create_app(Settings(_env_file=None))

    @app.get("/fail")
    def fail():
        raise error

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/fail")
    assert response.status_code == status
    assert response.json()["code"] == code
    assert response.headers["X-Request-ID"]
    assert "private" not in response.text
    assert "private" not in caplog.text
    assert type(error).__name__ in caplog.text
