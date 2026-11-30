import base64
import binascii
import json
from datetime import date as Date
from uuid import UUID

from sqlalchemy import select, tuple_
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.transactions.domain import TransactionType, validate_date
from app.transactions.model import Transaction


class TransactionRepository:
    def __init__(self, session: Session):
        self.session = session

    def get(self, transaction_id: UUID) -> Transaction | None:
        return self.session.get(Transaction, transaction_id)

    def add(self, transaction: Transaction) -> None:
        self.session.add(transaction)
        self.session.flush()

    def delete(self, transaction: Transaction) -> None:
        self.session.delete(transaction)

    def list(
        self,
        type: TransactionType | None = None,
        category: str | None = None,
        date_from: Date | None = None,
        date_to: Date | None = None,
        cursor: str | None = None,
        limit: int = 50,
    ) -> tuple[list[Transaction], str | None]:
        filters = {
            "type": type,
            "category": category,
            "date_from": date_from.isoformat() if date_from else None,
            "date_to": date_to.isoformat() if date_to else None,
        }
        statement = select(Transaction)
        if type is not None:
            statement = statement.where(Transaction.type == type)
        if category is not None:
            statement = statement.where(Transaction.category == category)
        if date_from is not None:
            statement = statement.where(Transaction.date >= date_from)
        if date_to is not None:
            statement = statement.where(Transaction.date <= date_to)
        if cursor is not None:
            cursor_date, cursor_id = self._decode_cursor(cursor, filters)
            statement = statement.where(
                tuple_(Transaction.date, Transaction.id)
                < tuple_(cursor_date, cursor_id)
            )
        statement = statement.order_by(
            Transaction.date.desc(), Transaction.id.desc()
        ).limit(limit + 1)
        rows = list(self.session.scalars(statement))
        items = rows[:limit]
        next_cursor = None
        if len(rows) > limit:
            last = items[-1]
            payload = {
                "v": 1,
                "date": last.date.isoformat(),
                "id": str(last.id),
                "filters": filters,
            }
            next_cursor = (
                base64.urlsafe_b64encode(json.dumps(payload).encode())
                .decode()
                .rstrip("=")
            )
        return items, next_cursor

    @staticmethod
    def _decode_cursor(cursor: str, filters: dict) -> tuple[Date, UUID]:
        try:
            raw = base64.b64decode(
                cursor + "=" * (-len(cursor) % 4), altchars=b"-_", validate=True
            )
            payload = json.loads(raw)
            if (
                set(payload) != {"v", "date", "id", "filters"}
                or payload["v"] != 1
                or payload["filters"] != filters
            ):
                raise ValueError
            return validate_date(payload["date"]), UUID(payload["id"])
        except (
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            UnicodeError,
            binascii.Error,
        ):
            raise ApiError(
                "invalid_cursor",
                "Invalid cursor for the selected filters.",
                field="cursor",
            ) from None
