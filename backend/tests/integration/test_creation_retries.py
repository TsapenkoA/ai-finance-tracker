from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.transactions.model import Transaction
from app.transactions.schemas import TransactionCreate
from app.transactions.service import TransactionService


PAYLOAD = {
    "type": "expense",
    "amount": "5.00",
    "date": "2026-10-01",
    "description": "Coffee",
    "category": "Food",
}


@pytest.mark.parametrize(
    "path,source", [("/transactions", "manual"), ("/ai/confirm", "ai")]
)
def test_retry_after_lost_response_returns_original_without_duplicate(
    client, path, source
):
    headers = {"Idempotency-Key": str(uuid4())}
    first = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    assert first.status_code == 201
    retry = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    assert retry.status_code == 201 and retry.json() == first.json()
    assert retry.json()["source"] == source
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 1
    conflict = client.post(
        "/api/v1" + path, json=PAYLOAD | {"amount": "6.00"}, headers=headers
    )
    assert conflict.status_code == 409
    assert (
        client.post(
            "/api/v1" + path, json=PAYLOAD, headers={"Idempotency-Key": str(uuid4())}
        ).status_code
        == 201
    )
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 2


def test_concurrent_retries_are_atomic(pg_engine):
    request_id = uuid4()

    def create(_):
        with Session(pg_engine, expire_on_commit=False) as session:
            return (
                TransactionService(session)
                .create(TransactionCreate(**PAYLOAD), request_id=request_id)
                .id
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        ids = list(pool.map(create, range(2)))
    assert ids[0] == ids[1]
    with Session(pg_engine) as session:
        assert session.scalar(select(func.count()).select_from(Transaction)) == 1
