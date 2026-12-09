from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from app.transactions.model import Transaction
from scripts.seed_reference import seed_reference


def test_numbered_pages_include_totals_for_the_whole_filtered_selection(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    params = {"page": 1, "limit": 2, "date_from": "2026-10-01", "date_to": "2026-10-31"}
    first = client.get("/api/v1/transactions", params=params)
    assert first.status_code == 200
    result = first.json()
    assert result["page"] == 1
    assert result["total"] == 5
    assert result["total_pages"] == 3
    assert result["total_income"] == "3000.00"
    assert result["total_expenses"] == "1350.50"
    assert len(result["items"]) == 2
    ids = [row["id"] for row in result["items"]]
    for page in [2, 3]:
        response = client.get("/api/v1/transactions", params=params | {"page": page})
        assert response.status_code == 200
        ids.extend(row["id"] for row in response.json()["items"])
    assert len(ids) == len(set(ids)) == 5
    assert client.get("/api/v1/transactions", params=params | {"page": 99}).json()["page"] == 3
    assert set(client.get("/api/v1/transactions").json()) == {
        "items",
        "next_cursor",
        "total",
        "total_income",
        "total_expenses",
    }


def test_search_is_case_insensitive_and_escapes_wildcards(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
        session.add(
            Transaction(
                type="expense",
                amount=Decimal("0.10"),
                date=date(2026, 10, 1),
                description="Discount 100% code_1",
                category="Other",
                source="manual",
            )
        )
    groceries = client.get("/api/v1/transactions", params={"page": 1, "q": " GROCERIES "}).json()
    assert groceries["total"] == 2
    assert groceries["total_expenses"] == "720.00"
    for query in ["%", "_"]:
        result = client.get("/api/v1/transactions", params={"page": 1, "q": query}).json()
        assert result["total"] == 1
        assert result["total_expenses"] == "0.10"
    empty = client.get("/api/v1/transactions", params={"page": 1, "q": "missing"}).json()
    assert empty["items"] == []
    assert empty["total_pages"] == 1
    assert empty["total_income"] == empty["total_expenses"] == "0.00"


def test_date_sorting_works_with_pages_and_cursors(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    params = {"sort": "asc", "limit": 2}
    seen = []
    while True:
        result = client.get("/api/v1/transactions", params=params).json()
        seen.extend((row["date"], row["id"]) for row in result["items"])
        if result["next_cursor"] is None:
            break
        params["cursor"] = result["next_cursor"]
    assert seen == sorted(seen)
    assert len(seen) == len(set(seen)) == 8
    paged = client.get("/api/v1/transactions", params={"page": 1, "sort": "asc"}).json()
    assert [(row["date"], row["id"]) for row in paged["items"]] == seen


@pytest.mark.parametrize(
    "params",
    [
        {"page": 0},
        {"page": 1, "cursor": "cursor"},
        {"page": 1, "q": "x" * 256},
        {"sort": "invalid"},
    ],
)
def test_invalid_page_queries_are_rejected(client, params):
    assert client.get("/api/v1/transactions", params=params).status_code == 422


def test_deleting_last_record_on_page_clamps_page_and_refreshes_totals(client, pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)
    params = {"page": 3, "limit": 2, "date_from": "2026-10-01", "date_to": "2026-10-31"}
    last = client.get("/api/v1/transactions", params=params).json()
    assert len(last["items"]) == 1
    removed = last["items"][0]
    assert (
        client.delete(
            f"/api/v1/transactions/{removed['id']}", params={"expected_version": removed["version"]}
        ).status_code
        == 204
    )
    updated = client.get("/api/v1/transactions", params=params).json()
    assert updated["page"] == updated["total_pages"] == 2
    assert updated["total"] == 4
    assert len(updated["items"]) == 2
    money_key = "total_income" if removed["type"] == "income" else "total_expenses"
    assert Decimal(updated[money_key]) == Decimal(last[money_key]) - Decimal(removed["amount"])
