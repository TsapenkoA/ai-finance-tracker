from dataclasses import asdict
from datetime import datetime
from uuid import UUID
from hashlib import sha256
import json

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.transactions.domain import (
    CATEGORIES,
    DEFAULT_CATEGORIES,
    TransactionData,
    TransactionSource,
)
from app.transactions.model import Transaction, TransactionCreation
from app.transactions.repository import TransactionRepository
from app.transactions.schemas import (
    TransactionCreate,
    TransactionListQuery,
    TransactionUpdate,
    TransactionResponse,
)


class TransactionService:
    def __init__(self, session: Session):
        self.session = session
        self.repository = TransactionRepository(session)

    def get(self, transaction_id: UUID, *, for_update: bool = False) -> Transaction:
        transaction = self.repository.get(transaction_id, for_update=for_update)
        if transaction is None:
            raise ApiError(
                "transaction_not_found", "Transaction not found.", status_code=404
            )
        return transaction

    def list(self, query: TransactionListQuery) -> dict:
        options = query.model_dump()
        page = options.pop("page")
        if page is not None:
            options.pop("cursor")
            return self.repository.paged(page=page, **options)
        items, next_cursor = self.repository.list(**options)
        return {"items": items, "next_cursor": next_cursor}

    def create(
        self,
        data: TransactionCreate,
        source: TransactionSource = TransactionSource.MANUAL,
        request_id: UUID | None = None,
    ) -> Transaction | TransactionResponse:
        values = TransactionData(**data.model_dump(), source=source)
        fingerprint = sha256(
            json.dumps(
                {**data.model_dump(mode="json"), "source": source}, sort_keys=True
            ).encode()
        ).hexdigest()
        with self.session.begin():
            if request_id:
                self.session.execute(
                    text("SELECT pg_advisory_xact_lock(:key)"),
                    {"key": request_id.int & ((1 << 63) - 1)},
                )
                previous = self.session.get(TransactionCreation, request_id)
                if previous:
                    if previous.fingerprint != fingerprint:
                        raise ApiError(
                            "idempotency_conflict",
                            "This request was already used for a different transaction.",
                            status_code=409,
                        )
                    transaction = self.repository.get(UUID(previous.response["id"]))
                    if transaction is None:
                        raise ApiError(
                            "transaction_deleted",
                            "The earlier transaction was saved, but has since been deleted. "
                            "Nothing was added. Submit again to create a new transaction.",
                            status_code=410,
                        )
                    return transaction
            transaction = Transaction(**asdict(values))
            self.repository.add(transaction)
            if request_id:
                self.session.add(
                    TransactionCreation(
                        id=request_id,
                        fingerprint=fingerprint,
                        response=TransactionResponse.model_validate(
                            transaction
                        ).model_dump(mode="json"),
                    )
                )
        return transaction

    def update(self, transaction_id: UUID, data: TransactionUpdate) -> Transaction:
        with self.session.begin():
            transaction = self.get(transaction_id, for_update=True)
            changes = data.model_dump(exclude_unset=True)
            expected = changes.pop("expected_updated_at", None)
            if expected is not None and transaction.updated_at != expected:
                raise ApiError(
                    "transaction_conflict",
                    "This transaction has changed in another tab. Your changes were not saved. "
                    "Close this form and reopen the transaction to review the latest version.",
                    status_code=409,
                )
            values = {
                field: getattr(transaction, field)
                for field in (
                    "type",
                    "amount",
                    "date",
                    "description",
                    "category",
                    "source",
                )
            }
            values.update(changes)
            if "type" in changes and "category" not in changes:
                if values["category"] not in CATEGORIES[values["type"]]:
                    values["category"] = DEFAULT_CATEGORIES[values["type"]]
            validated = TransactionData(**values)
            for field, value in asdict(validated).items():
                setattr(transaction, field, value)
            self.session.flush()
            self.session.refresh(transaction)
        return transaction

    def delete(self, transaction_id: UUID, expected_updated_at: datetime | None = None) -> None:
        with self.session.begin():
            transaction = self.get(transaction_id, for_update=True)
            if expected_updated_at is not None and transaction.updated_at != expected_updated_at:
                raise ApiError(
                    "transaction_conflict",
                    "This transaction has changed in another tab. Nothing was deleted. "
                    "Close this dialog and review the latest version before deleting.",
                    status_code=409,
                )
            self.repository.delete(transaction)
