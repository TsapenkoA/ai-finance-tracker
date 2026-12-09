from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest
from sqlalchemy import insert, inspect, text
from sqlalchemy.exc import DBAPIError

from alembic import command
from app.transactions.model import Transaction
from tests.conftest import migration_config


def test_migration_creates_schema_and_can_be_reversed(pg_engine):
    inspector = inspect(pg_engine)
    assert "transactions" in inspector.get_table_names()
    assert any(
        index["name"] == "ix_transactions_date_id"
        for index in inspector.get_indexes("transactions")
    )
    with pg_engine.begin() as connection:
        config = migration_config(connection)
        command.check(config)
        command.downgrade(config, "base")
        assert "transactions" not in inspect(connection).get_table_names()
        command.upgrade(config, "head")
        assert "transactions" in inspect(connection).get_table_names()


def test_version_and_receipt_upgrade_preserves_existing_financial_rows(pg_engine):
    transaction_id, receipt_id = uuid4(), uuid4()
    with pg_engine.begin() as connection:
        config = migration_config(connection)
        command.downgrade(config, "0002")
        connection.execute(
            text(
                "INSERT INTO transactions (id, type, amount, date, description, category, source) VALUES (:id, 'expense', 5.25, '2026-10-01', 'Existing record', 'Food', 'manual')"
            ),
            {"id": transaction_id},
        )
        connection.execute(
            text(
                "INSERT INTO transaction_creations (id, fingerprint, response) VALUES (:id, :fingerprint, jsonb_build_object('id', CAST(:transaction_id AS text)))"
            ),
            {"id": receipt_id, "fingerprint": "a" * 64, "transaction_id": str(transaction_id)},
        )
        before = connection.execute(
            text(
                "SELECT id, type, amount, date, description, category, source, created_at, updated_at FROM transactions"
            )
        ).all()
        command.upgrade(config, "head")
        after = connection.execute(
            text(
                "SELECT id, type, amount, date, description, category, source, created_at, updated_at FROM transactions"
            )
        ).all()
        assert after == before
        assert connection.scalar(text("SELECT version FROM transactions")) == 1
        assert (
            connection.scalar(
                text("SELECT transaction_id FROM transaction_creations WHERE id=:id"),
                {"id": receipt_id},
            )
            == transaction_id
        )


@pytest.mark.parametrize(
    "changes",
    [
        {"amount": Decimal("0")},
        {"amount": Decimal("-1")},
        {"amount": Decimal("1.001")},
        {"amount": Decimal("1.000")},
        {"amount": Decimal("1000000000000.00")},
        {"amount": Decimal("NaN")},
        {"amount": Decimal("Infinity")},
        {"type": "other"},
        {"category": "Salary"},
        {"category": "Unknown"},
        {"source": "import"},
        {"description": ""},
        {"description": " \t\n"},
        {"description": "x" * 256},
    ],
)
def test_database_constraints_reject_invalid_writes(pg_engine, changes):
    values = {
        "type": "expense",
        "amount": Decimal("5.00"),
        "date": date(2026, 10, 1),
        "description": "Coffee",
        "category": "Food",
        "source": "manual",
    }
    with pytest.raises(DBAPIError):
        with pg_engine.begin() as connection:
            connection.execute(insert(Transaction).values(**(values | changes)))
