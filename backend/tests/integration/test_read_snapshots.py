from datetime import date
from decimal import Decimal
from uuid import UUID

import pytest
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.transactions.model import Transaction


@pytest.mark.parametrize("path", ["/api/v1/dashboard?month=2026-10", "/api/v1/transactions?page=1"])
@pytest.mark.parametrize("mutation", ["insert", "update", "delete"])
def test_totals_and_details_share_a_snapshot_during_concurrent_changes(
    client, pg_engine, path, mutation
):
    payload = {
        "type": "expense",
        "amount": "10.00",
        "date": "2026-10-01",
        "description": "First",
        "category": "Food",
    }
    created = client.post("/api/v1/transactions", json=payload)
    assert created.status_code == 201
    changed = False

    def insert_after_totals(connection, cursor, statement, params, context, many):
        nonlocal changed
        if (
            changed
            or not statement.lstrip().upper().startswith("SELECT")
            or "count(" not in statement.lower()
        ):
            return
        changed = True
        with Session(pg_engine) as writer, writer.begin():
            if mutation == "insert":
                writer.add(
                    Transaction(
                        type="expense",
                        amount=Decimal("5.00"),
                        date=date(2026, 10, 2),
                        description="Concurrent",
                        category="Food",
                    )
                )
            else:
                record = writer.get(Transaction, UUID(created.json()["id"]))
                if mutation == "update":
                    record.amount = Decimal("5.00")
                    record.category = "Transport"
                else:
                    writer.delete(record)

    event.listen(pg_engine, "after_cursor_execute", insert_after_totals)
    try:
        data = client.get(path).json()
    finally:
        event.remove(pg_engine, "after_cursor_execute", insert_after_totals)
    assert changed
    assert data["total_expenses"] == "10.00"
    if "items" in data:
        assert data["total"] == len(data["items"]) == 1
    else:
        assert sum(Decimal(item["amount"]) for item in data["categories"]) == Decimal("10.00")
    assert (
        client.get("/api/v1/transactions?page=1").json()["total"]
        == {"insert": 2, "update": 1, "delete": 0}[mutation]
    )
