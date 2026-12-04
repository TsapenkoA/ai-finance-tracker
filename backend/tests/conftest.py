import os
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import Settings
from app.db.session import get_session
from app.main import create_app


@pytest.fixture(autouse=True)
def block_external_http(monkeypatch):
    def blocked(self, request):
        raise AssertionError("External HTTP is disabled in tests. Use MockTransport.")

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", blocked)


def migration_config(connection) -> Config:
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["connection"] = connection
    return config


@pytest.fixture
def pg_engine():
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to run PostgreSQL integration tests.")
    parsed = make_url(url)
    if parsed.get_backend_name() != "postgresql" or not (
        parsed.database or ""
    ).endswith("_test"):
        pytest.fail(
            "TEST_DATABASE_URL must point to a PostgreSQL database ending in _test."
        )
    schema = "test_" + uuid4().hex
    admin = create_engine(url, connect_args={"connect_timeout": 3})
    engine = None
    try:
        with admin.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        engine = create_engine(
            url,
            connect_args={"options": f"-csearch_path={schema}", "connect_timeout": 3},
        )
        with engine.begin() as connection:
            command.upgrade(migration_config(connection), "head")
        yield engine
    finally:
        if engine is not None:
            engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin.dispose()


@pytest.fixture
def client(pg_engine):
    settings = Settings(
        _env_file=None, database_url=pg_engine.url.render_as_string(hide_password=False)
    )
    app = create_app(settings)

    def test_session():
        with Session(pg_engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[get_session] = test_session
    with TestClient(app) as test_client:
        yield test_client
