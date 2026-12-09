import json
from dataclasses import asdict
from datetime import timedelta
from hashlib import sha256
from uuid import UUID

from sqlalchemy import delete, func, text
from sqlalchemy.orm import Session

from app.errors import AppError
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
    TransactionResponse,
    TransactionUpdate,
)


class TransactionService:
    def __init__(self, session: Session):
        self.session = session
        self.repository = TransactionRepository(session)

    def get(self, transaction_id: UUID, *, for_update: bool = False) -> Transaction:
        transaction = self.repository.get(transaction_id, for_update=for_update)
        if transaction is None:
            raise AppError("transaction_not_found", "Transaction not found.")
        return transaction

    def list(self, query: TransactionListQuery) -> dict:
        options = query.model_dump()
        page = options.pop("page")
        if page is not None:
            options.pop("cursor")
            return self.repository.paged(page=page, **options)
        items, next_cursor = self.repository.list(**options)
        totals = self.repository.totals(
            **{key: options[key] for key in ("type", "category", "date_from", "date_to", "q")}
        )
        return {
            "items": items,
            "next_cursor": next_cursor,
            **{key: totals[key] for key in ("total", "total_income", "total_expenses")},
        }

    def create(
        self,
        data: TransactionCreate,
        source: TransactionSource = TransactionSource.MANUAL,
        request_id: UUID | None = None,
    ) -> Transaction | TransactionResponse:
        values = TransactionData(**data.model_dump(), source=source)
        fingerprint = sha256(
            json.dumps({**data.model_dump(mode="json"), "source": source}, sort_keys=True).encode()
        ).hexdigest()
        with self.session.begin():
            self.session.execute(
                delete(TransactionCreation).where(
                    TransactionCreation.created_at < func.now() - timedelta(days=30)
                )
            )
            if request_id:
                self.session.execute(
                    text("SELECT pg_advisory_xact_lock(:key)"),
                    {"key": request_id.int & ((1 << 63) - 1)},
                )
                previous = self.session.get(TransactionCreation, request_id)
                if previous:
                    if previous.fingerprint != fingerprint:
                        raise AppError(
                            "idempotency_conflict",
                            "This request was already used for a different transaction.",
                        )
                    transaction = (
                        self.repository.get(previous.transaction_id)
                        if previous.transaction_id
                        else None
                    )
                    if transaction is None:
                        raise AppError(
                            "transaction_deleted",
                            "The earlier transaction was saved, but has since been deleted. "
                            "Nothing was added. Submit again to create a new transaction.",
                        )
                    return transaction
            transaction = Transaction(**asdict(values))
            self.repository.add(transaction)
            if request_id:
                self.session.add(
                    TransactionCreation(
                        id=request_id,
                        fingerprint=fingerprint,
                        transaction_id=transaction.id,
                    )
                )
        return transaction

    def update(self, transaction_id: UUID, data: TransactionUpdate) -> Transaction:
        with self.session.begin():
            transaction = self.get(transaction_id, for_update=True)
            changes = data.model_dump(exclude_unset=True)
            expected = changes.pop("expected_version")
            if transaction.version != expected:
                raise AppError(
                    "transaction_conflict",
                    "This transaction has changed in another tab. Your changes were not saved. "
                    "Review the latest record before confirming your changes.",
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
            transaction.version += 1
            self.session.flush()
            self.session.refresh(transaction)
        return transaction

    def delete(self, transaction_id: UUID, expected_version: int) -> None:
        with self.session.begin():
            transaction = self.get(transaction_id, for_update=True)
            if transaction.version != expected_version:
                raise AppError(
                    "transaction_conflict",
                    "This transaction has changed in another tab. Nothing was deleted. "
                    "Close this dialog and review the latest version before deleting.",
                )
            self.repository.delete(transaction)

    def creation_status(self, request_id: UUID) -> dict:
        with self.session.begin():
            self.session.execute(
                text("SELECT pg_advisory_xact_lock(:key)"),
                {"key": request_id.int & ((1 << 63) - 1)},
            )
            creation = self.session.get(TransactionCreation, request_id)
            if creation is None:
                return {"status": "not_saved", "transaction": None}
            record = (
                self.repository.get(creation.transaction_id) if creation.transaction_id else None
            )
            return {"status": "saved" if record else "deleted", "transaction": record}
