from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.infrastructure.config import Settings
from app.main import create_app


def test_health_checks_database_and_disposes_engine(monkeypatch):
    engine = MagicMock()
    monkeypatch.setattr("app.main.create_engine", lambda *args, **kwargs: engine)

    with TestClient(create_app(Settings(_env_file=None))) as client:
        response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
    statement = engine.connect.return_value.__enter__.return_value.execute.call_args.args[0]
    assert str(statement) == "SELECT 1"
    engine.dispose.assert_called_once()


def test_health_hides_database_connection_errors(monkeypatch):
    engine = MagicMock()
    engine.connect.side_effect = OperationalError(
        None, None, Exception("private database credentials")
    )
    monkeypatch.setattr("app.main.create_engine", lambda *args, **kwargs: engine)

    with TestClient(create_app(Settings(_env_file=None))) as client:
        response = client.get("/api/v1/health")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable", "database": "unavailable"}
    assert "private" not in response.text


def test_cors_allows_only_configured_frontend(monkeypatch):
    monkeypatch.setattr("app.main.create_engine", lambda *args, **kwargs: MagicMock())
    settings = Settings(_env_file=None, cors_origins=["http://localhost:5173"])

    with TestClient(create_app(settings)) as client:
        for origin, allowed in [
            ("http://localhost:5173", True),
            ("http://untrusted.example", False),
        ]:
            response = client.options(
                "/api/v1/health",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert response.status_code == (200 if allowed else 400)
            assert response.headers.get("access-control-allow-origin") == (
                origin if allowed else None
            )
