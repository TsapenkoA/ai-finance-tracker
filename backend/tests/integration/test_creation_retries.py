from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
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


@pytest.mark.parametrize("path,source", [("/transactions", "manual"), ("/ai/confirm", "ai")])
def test_retry_after_lost_response_returns_original_without_duplicate(client, path, source):
    headers = {"Idempotency-Key": str(uuid4())}
    first = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    assert first.status_code == 201
    retry = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    assert retry.status_code == 201 and retry.json() == first.json()
    assert retry.json()["source"] == source
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 1
    conflict = client.post("/api/v1" + path, json=PAYLOAD | {"amount": "6.00"}, headers=headers)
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
    barrier = Barrier(2)

    def create(_):
        with Session(pg_engine, expire_on_commit=False) as session:
            barrier.wait(timeout=5)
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


@pytest.mark.parametrize("path", ["/transactions", "/ai/confirm"])
def test_retry_cannot_report_success_for_a_deleted_transaction(client, path):
    headers = {"Idempotency-Key": str(uuid4())}
    first = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    url = f"/api/v1/transactions/{first.json()['id']}"
    assert (
        client.delete(url, params={"expected_version": first.json()["version"]}).status_code == 204
    )
    retry = client.post("/api/v1" + path, json=PAYLOAD, headers=headers)
    assert retry.status_code == 410
    assert retry.json()["code"] == "transaction_deleted"
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 0
    assert client.post("/api/v1" + path, json=PAYLOAD, headers=headers).status_code == 410
    explicit_create = client.post(
        "/api/v1" + path, json=PAYLOAD, headers={"Idempotency-Key": str(uuid4())}
    )
    assert explicit_create.status_code == 201
    assert explicit_create.json()["id"] != first.json()["id"]


def test_retry_returns_current_record_after_an_edit(client):
    headers = {"Idempotency-Key": str(uuid4())}
    first = client.post("/api/v1/transactions", json=PAYLOAD, headers=headers)
    url = f"/api/v1/transactions/{first.json()['id']}"
    edited = client.patch(
        url,
        json={
            "description": "Updated in another tab",
            "amount": "7.25",
            "expected_version": first.json()["version"],
        },
    )
    retry = client.post("/api/v1/transactions", json=PAYLOAD, headers=headers)
    assert retry.status_code == 201
    assert retry.json() == edited.json()
    assert client.get("/api/v1/transactions?page=1").json()["total"] == 1
