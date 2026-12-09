import os
from pathlib import Path
from uuid import uuid4

import uvicorn
from alembic.config import Config
from pydantic import PostgresDsn, SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from alembic import command
from app.infrastructure.config import Settings
from app.main import create_app
from scripts.seed_reference import seed_reference


def main():
    raw = os.environ.get("TEST_DATABASE_URL", "")
    url = make_url(raw)
    if url.get_backend_name() != "postgresql" or not (url.database or "").endswith("_test"):
        raise RuntimeError("Browser smoke tests require a PostgreSQL database ending in _test.")
    schema = "smoke_" + uuid4().hex
    admin = create_engine(url)
    engine = None
    try:
        with admin.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        scoped = url.update_query_dict({"options": f"-csearch_path={schema}"})
        engine = create_engine(scoped)
        with engine.begin() as connection:
            config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
        with Session(engine) as session, session.begin():
            seed_reference(session)
        settings = Settings(
            database_url=PostgresDsn(scoped.render_as_string(hide_password=False)),
            gemini_api_key=SecretStr(""),
            cors_origins=["http://127.0.0.1:5174"],
        )
        uvicorn.run(create_app(settings), host="127.0.0.1", port=8002, log_level="warning")
    finally:
        if engine is not None:
            engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin.dispose()


if __name__ == "__main__":
    main()
