from datetime import date
from decimal import Decimal

import pytest
from alembic import command
from sqlalchemy import inspect, insert
from sqlalchemy.exc import DBAPIError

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
