import base64
import json
from datetime import date
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.transactions.model import Transaction
from scripts.seed_reference import seed_reference

PAYLOAD = {
    "type": "expense",
    "amount": "5.00",
    "date": "2026-10-01",
    "description": "Coffee",
    "category": "Food",
}


def test_stale_delete_preserves_the_updated_transaction(client):
    first = client.post("/api/v1/transactions", json=PAYLOAD).json()
    url = f"/api/v1/transactions/{first['id']}"
    updated = client.patch(
        url, json={"amount": "500.00", "expected_version": first["version"]}
    ).json()
    stale = client.delete(url, params={"expected_version": first["version"]})
    assert stale.status_code == 409
    assert stale.json()["code"] == "transaction_conflict"
    assert client.get(url).json() == updated
    assert client.delete(url, params={"expected_version": updated["version"]}).status_code == 204


@pytest.mark.parametrize("version", ["invalid", "2026-10-01T12:00:00"])
def test_delete_rejects_invalid_or_naive_versions(client, version):
    record = client.post("/api/v1/transactions", json=PAYLOAD).json()
    url = f"/api/v1/transactions/{record['id']}"
    assert client.delete(url, params={"expected_version": version}).status_code == 422
    assert client.get(url).status_code == 200


def test_stale_edit_cannot_overwrite_a_newer_amount(client):
    first = client.post("/api/v1/transactions", json=PAYLOAD).json()
    url = f"/api/v1/transactions/{first['id']}"
    second = client.patch(url, json={"amount": "7.25", "expected_version": first["version"]})
    assert second.status_code == 200
    stale = client.patch(
        url,
        json=PAYLOAD | {"description": "Changed description", "expected_version": first["version"]},
    )
    assert stale.status_code == 409
    assert stale.json()["code"] == "transaction_conflict"
    assert client.get(url).json() == second.json()
    fresh = client.patch(
        url,
        json={"description": "Changed description", "expected_version": second.json()["version"]},
    )
    assert fresh.status_code == 200
    assert fresh.json()["amount"] == "7.25"


def test_concurrent_conditional_edits_allow_only_one_writer(client, pg_engine):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.errors import AppError
    from app.transactions.schemas import TransactionUpdate
    from app.transactions.service import TransactionService

    first = client.post("/api/v1/transactions", json=PAYLOAD).json()
    barrier = Barrier(2)

    def edit(amount):
        with Session(pg_engine, expire_on_commit=False) as session:
            barrier.wait(timeout=5)
            try:
                TransactionService(session).update(
                    UUID(first["id"]),
                    TransactionUpdate(amount=amount, expected_version=first["version"]),
                )
                return 200
            except AppError as error:
                return 409 if error.code == "transaction_conflict" else 422

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(edit, ["7.25", "9.00"]))
    assert sorted(statuses) == [200, 409]


def test_crud_validates_edits_and_deletes(client):
    created = client.post("/api/v1/transactions", json=PAYLOAD)
    assert created.status_code == 201
    item = created.json()
    url = created.headers["location"]
    assert UUID(item["id"])
    assert item["amount"] == "5.00"
    assert item["source"] == "manual"
    assert item["created_at"] and item["updated_at"]
    assert client.get(url).json() == item

    edited = client.patch(
        url,
        json={
            "amount": "24.50",
            "description": "  Taxi  ",
            "category": "Transport",
            "date": "2099-01-01",
            "expected_version": item["version"],
        },
    )
    assert edited.status_code == 200
    assert edited.json()["amount"] == "24.50"
    assert edited.json()["description"] == "Taxi"
    assert edited.json()["date"] == "2099-01-01"
    assert edited.json()["created_at"] == item["created_at"]
    assert edited.json()["updated_at"] >= item["updated_at"]

    rejected = client.patch(
        url, json={"amount": "1.001", "expected_version": edited.json()["version"]}
    )
    assert rejected.status_code == 422
    assert rejected.json()["code"] == "validation_error"
    assert rejected.json()["fields"][0]["field"] == "amount"
    assert client.get(url).json()["amount"] == "24.50"

    deleted = client.delete(url, params={"expected_version": edited.json()["version"]})
    assert deleted.status_code == 204
    assert deleted.content == b""
    assert client.get(url).status_code == 404
    assert client.get("/api/v1/transactions").json() == {
        "items": [],
        "next_cursor": None,
        "total": 0,
        "total_income": "0.00",
        "total_expenses": "0.00",
    }


def test_type_change_resets_only_inherited_category(client):
    url = client.post("/api/v1/transactions", json=PAYLOAD).headers["location"]
    changed = client.patch(url, json={"type": "income", "expected_version": 1})
    assert changed.status_code == 200
    assert changed.json()["category"] == "Other income"

    assert (
        client.patch(
            url,
            json={
                "type": "expense",
                "category": "Salary",
                "expected_version": changed.json()["version"],
            },
        ).status_code
        == 422
    )
    assert client.get(url).json()["type"] == "income"
    salary = client.patch(
        url, json={"category": "Salary", "expected_version": changed.json()["version"]}
    ).json()
    assert salary["category"] == "Salary"
    assert (
        client.patch(url, json={"type": "expense", "expected_version": salary["version"]}).json()[
            "category"
        ]
        == "Other"
    )


def test_manual_source_cannot_be_spoofed_and_ai_source_survives_edit(client, pg_engine):
    assert client.post("/api/v1/transactions", json=PAYLOAD | {"source": "ai"}).status_code == 422
    ai_id = uuid4()
    with Session(pg_engine) as session, session.begin():
        session.add(
            Transaction(
                id=ai_id,
                type="expense",
                amount=Decimal("5.00"),
                date=date(2026, 10, 1),
                description="AI coffee",
                category="Food",
                source="ai",
            )
        )
    url = f"/api/v1/transactions/{ai_id}"
    updated = client.patch(url, json={"description": "Corrected coffee", "expected_version": 1})
    assert updated.status_code == 200
    assert updated.json()["source"] == "ai"
    assert client.patch(url, json={"source": "manual"}).status_code == 422
    assert client.get(url).json()["source"] == "ai"


@pytest.mark.parametrize(
    "changes",
    [
        {"amount": "0"},
        {"amount": "-1"},
        {"amount": "1.001"},
        {"amount": "NaN"},
        {"amount": 0.1},
        {"amount": "1000000000000.00"},
        {"type": "transfer"},
        {"category": "Salary"},
        {"category": "Unknown"},
        {"description": " \t"},
        {"description": "x" * 256},
        {"date": "2026-02-30"},
        {"date": "2026-10-01T12:00:00"},
    ],
)
def test_invalid_create_requests_do_not_write_rows(client, changes):
    response = client.post("/api/v1/transactions", json=PAYLOAD | changes)
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
    assert response.json()["fields"]
    assert client.get("/api/v1/transactions").json()["items"] == []


def test_default_date_category_and_empty_patch(client):
    response = client.post(
        "/api/v1/transactions",
        json={"type": "income", "amount": "3000", "description": "Salary"},
    )
    assert response.status_code == 201
    assert response.json()["date"] == date.today().isoformat()
    assert response.json()["category"] == "Other income"
    assert response.json()["amount"] == "3000.00"
    url = response.headers["location"]
    assert client.patch(url, json={}).status_code == 422
    assert client.patch(url, json={"amount": None}).status_code == 422


def test_missing_records_and_invalid_uuid_return_consistent_errors(client):
    url = f"/api/v1/transactions/{uuid4()}"
    for response in (
        client.get(url),
        client.patch(url, json={"description": "Missing", "expected_version": 1}),
        client.delete(url, params={"expected_version": 1}),
    ):
        assert response.status_code == 404
        assert response.json() == {
            "code": "transaction_not_found",
            "message": "Transaction not found.",
            "fields": [],
        }
    response = client.get("/api/v1/transactions/not-a-uuid")
    assert response.status_code == 422
    assert response.json()["fields"][0]["field"] == "transaction_id"


def test_keyset_pagination_has_no_gaps_or_duplicates(client, pg_engine):
    rows = [
        Transaction(
            id=UUID(int=index),
            type="expense",
            amount=Decimal("1.00"),
            date=date(2026, 10, 1 + index % 3),
            description=f"Entry {index}",
            category="Food",
            source="manual",
        )
        for index in range(1, 76)
    ]
    expected = [
        str(row.id) for row in sorted(rows, key=lambda row: (row.date, row.id.int), reverse=True)
    ]
    with Session(pg_engine) as session, session.begin():
        session.add_all(rows)
    first = client.get("/api/v1/transactions").json()
    assert len(first["items"]) == 50
    assert first["next_cursor"]

    seen = []
    params = {"limit": 17}
    while True:
        response = client.get("/api/v1/transactions", params=params)
        assert response.status_code == 200
        page = response.json()
        assert 1 <= len(page["items"]) <= 17
        seen.extend(item["id"] for item in page["items"])
        if page["next_cursor"] is None:
            break
        params["cursor"] = page["next_cursor"]
        assert len(seen) <= len(expected)
    assert seen == expected
    assert len(set(seen)) == 75


def test_filters_are_inclusive_and_preserved_across_pages(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    params = {
        "type": "expense",
        "date_from": "2026-10-01",
        "date_to": "2026-10-20",
        "limit": 2,
    }
    first = client.get("/api/v1/transactions", params=params).json()
    second = client.get(
        "/api/v1/transactions", params=params | {"cursor": first["next_cursor"]}
    ).json()
    items = first["items"] + second["items"]
    assert len(items) == 4
    assert {item["category"] for item in items} == {
        "Food",
        "Transport",
        "Housing",
        "Entertainment",
    }
    assert second["next_cursor"] is None
    food = client.get(
        "/api/v1/transactions",
        params={"category": "Food", "date_from": "2026-10-12", "date_to": "2026-10-12"},
    ).json()
    assert len(food["items"]) == 1
    assert food["items"][0]["amount"] == "420.00"
    changed_filters = client.get(
        "/api/v1/transactions",
        params=params | {"cursor": first["next_cursor"], "category": "Food"},
    )
    assert changed_filters.status_code == 422
    assert changed_filters.json()["code"] == "invalid_cursor"


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 101},
        {"type": "transfer"},
        {"category": "Unknown"},
        {"type": "income", "category": "Food"},
        {"date_from": "2026-10-02", "date_to": "2026-10-01"},
        {"date_from": "2026-02-30"},
        {"cursor": "not-a-cursor!"},
        {"cursor": ""},
        {"unexpected": "value"},
    ],
)
def test_invalid_filters_and_cursors_are_rejected(client, params):
    response = client.get("/api/v1/transactions", params=params)
    assert response.status_code == 422
    assert response.json()["code"] in ("validation_error", "invalid_cursor")
    assert response.json()["fields"]


@pytest.mark.parametrize(
    "payload",
    [
        [],
        None,
        {"v": 2},
        {
            "v": 1,
            "date": "2026-10-01",
            "id": "invalid",
            "filters": {
                "type": None,
                "category": None,
                "date_from": None,
                "date_to": None,
            },
        },
    ],
)
def test_structurally_invalid_cursors_are_rejected(client, payload):
    cursor = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
    response = client.get("/api/v1/transactions", params={"cursor": cursor})
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_cursor"


def test_categories_are_exposed_by_type(client):
    response = client.get("/api/v1/categories")
    assert response.status_code == 200
    assert response.json()["income"] == ["Salary", "Other income"]
    assert "Food" in response.json()["expense"]


def test_reference_seed_is_repeatable_and_matches_specification(pg_engine):
    with Session(pg_engine) as session, session.begin():
        assert seed_reference(session) == 8
        assert seed_reference(session) == 0
        assert session.scalar(select(func.count()).select_from(Transaction)) == 8
        september = session.scalar(
            select(func.sum(Transaction.amount)).where(
                Transaction.type == "expense",
                Transaction.date.between(date(2026, 9, 1), date(2026, 9, 30)),
            )
        )
        october = session.scalar(
            select(func.sum(Transaction.amount)).where(
                Transaction.type == "expense",
                Transaction.date.between(date(2026, 10, 1), date(2026, 10, 31)),
            )
        )
        income = session.scalar(
            select(func.sum(Transaction.amount)).where(
                Transaction.type == "income",
                Transaction.date.between(date(2026, 10, 1), date(2026, 10, 31)),
            )
        )
        assert september == Decimal("1200.00")
        assert october == Decimal("1350.50")
        assert income == Decimal("3000.00")
        assert income - october == Decimal("1649.50")
        category_totals = dict(
            session.execute(
                select(Transaction.category, func.sum(Transaction.amount))
                .where(
                    Transaction.type == "expense",
                    Transaction.date.between(date(2026, 10, 1), date(2026, 10, 31)),
                )
                .group_by(Transaction.category)
            ).all()
        )
        assert category_totals == {
            "Housing": Decimal("800.00"),
            "Food": Decimal("420.00"),
            "Transport": Decimal("80.00"),
            "Entertainment": Decimal("50.50"),
        }
        item = session.scalar(select(Transaction).limit(1))
        item.description = "User correction"
        session.flush()
        assert seed_reference(session) == 0
        session.refresh(item)
        assert item.description == "User correction"
