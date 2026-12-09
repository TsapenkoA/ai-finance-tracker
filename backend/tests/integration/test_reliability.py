from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.rate_limit import AiRateLimit
from app.transactions.model import TransactionCreation

PAYLOAD = {
    "type": "expense",
    "amount": "5.00",
    "date": "2026-10-01",
    "description": "Coffee",
    "category": "Food",
}


def test_mutations_require_versions_and_preserve_the_record(client):
    first = client.post("/api/v1/transactions", json=PAYLOAD).json()
    url = f"/api/v1/transactions/{first['id']}"
    assert client.patch(url, json={"amount": "50.00"}).status_code == 422
    assert client.delete(url).status_code == 422
    assert client.get(url).json() == first
    second = client.patch(
        url, json={"amount": "50.00", "expected_version": first["version"]}
    ).json()
    assert second["version"] == first["version"] + 1
    assert client.delete(url, params={"expected_version": first["version"]}).status_code == 409
    assert client.get(url).json() == second


def test_creation_status_distinguishes_unsaved_saved_and_deleted(client):
    key = uuid4()
    url = f"/api/v1/transaction-creations/{key}"
    assert client.get(url).json() == {"status": "not_saved", "transaction": None}
    saved = client.post(
        "/api/v1/transactions", json=PAYLOAD, headers={"Idempotency-Key": str(key)}
    ).json()
    assert client.get(url).json() == {"status": "saved", "transaction": saved}
    assert (
        client.delete(
            f"/api/v1/transactions/{saved['id']}", params={"expected_version": saved["version"]}
        ).status_code
        == 204
    )
    assert client.get(url).json() == {"status": "deleted", "transaction": None}


def test_expired_receipts_are_cleaned_without_deleting_financial_data(client, pg_engine):
    key = uuid4()
    saved = client.post(
        "/api/v1/transactions", json=PAYLOAD, headers={"Idempotency-Key": str(key)}
    ).json()
    with Session(pg_engine) as session, session.begin():
        receipt = session.get(TransactionCreation, key)
        receipt.created_at = datetime.now(UTC) - timedelta(days=31)
    client.post("/api/v1/transactions", json=PAYLOAD)
    with Session(pg_engine) as session:
        assert session.get(TransactionCreation, key) is None
        assert len(session.scalars(select(TransactionCreation)).all()) == 0
    assert client.get(f"/api/v1/transactions/{UUID(saved['id'])}").status_code == 200
    assert client.get("/api/v1/transactions").json()["total"] == 2


def test_rate_limit_has_a_retry_header_and_does_not_limit_manual_records(client):
    client.app.state.ai_limit = AiRateLimit(1)
    client.post("/api/v1/ai/parse", json={"text": "Coffee $5"})
    limited = client.post("/api/v1/ai/parse", json={"text": "Coffee $5"})
    assert limited.status_code == 429
    assert limited.json()["code"] == "rate_limited"
    assert limited.headers["Retry-After"] == "60"
    assert client.post("/api/v1/transactions", json=PAYLOAD).status_code == 201
