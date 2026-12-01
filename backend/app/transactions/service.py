from dataclasses import asdict
from uuid import UUID

from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.transactions.domain import (
    CATEGORIES,
    DEFAULT_CATEGORIES,
    TransactionData,
    TransactionSource,
)
from app.transactions.model import Transaction
from app.transactions.repository import TransactionRepository
from app.transactions.schemas import (
    TransactionCreate,
    TransactionListQuery,
    TransactionUpdate,
)


class TransactionService:
    def __init__(self, session: Session):
        self.session = session
        self.repository = TransactionRepository(session)

    def get(self, transaction_id: UUID) -> Transaction:
        transaction = self.repository.get(transaction_id)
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
    ) -> Transaction:
        values = TransactionData(**data.model_dump(), source=source)
        with self.session.begin():
            transaction = Transaction(**asdict(values))
            self.repository.add(transaction)
        return transaction

    def update(self, transaction_id: UUID, data: TransactionUpdate) -> Transaction:
        with self.session.begin():
            transaction = self.get(transaction_id)
            changes = data.model_dump(exclude_unset=True)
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

    def delete(self, transaction_id: UUID) -> None:
        with self.session.begin():
            self.repository.delete(self.get(transaction_id))
