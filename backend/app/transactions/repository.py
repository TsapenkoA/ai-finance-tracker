import base64
import binascii
import json
from datetime import date as Date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import case, func, select, tuple_
from sqlalchemy.orm import Session

from app.errors import AppError
from app.transactions.domain import TransactionType, validate_date
from app.transactions.model import Transaction


class TransactionRepository:
    def __init__(self, session: Session):
        self.session = session

    def get(self, transaction_id: UUID, *, for_update: bool = False) -> Transaction | None:
        return self.session.get(
            Transaction,
            transaction_id,
            with_for_update=for_update,
            populate_existing=for_update,
        )

    def add(self, transaction: Transaction) -> None:
        self.session.add(transaction)
        self.session.flush()

    def delete(self, transaction: Transaction) -> None:
        self.session.delete(transaction)

    @staticmethod
    def _filtered_statement(type, category, date_from, date_to, q):
        statement = select(Transaction)
        if type is not None:
            statement = statement.where(Transaction.type == type)
        if category is not None:
            statement = statement.where(Transaction.category == category)
        if date_from is not None:
            statement = statement.where(Transaction.date >= date_from)
        if date_to is not None:
            statement = statement.where(Transaction.date <= date_to)
        if q:
            escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            statement = statement.where(Transaction.description.ilike(f"%{escaped}%", escape="\\"))
        return statement

    @staticmethod
    def _ordered(statement, sort):
        columns = (Transaction.date, Transaction.id)
        return statement.order_by(
            *(column.asc() if sort == "asc" else column.desc() for column in columns)
        )

    def totals(self, type=None, category=None, date_from=None, date_to=None, q="") -> dict:
        statement = self._filtered_statement(type, category, date_from, date_to, q)
        row = (
            self.session.execute(
                statement.with_only_columns(
                    func.count().label("total"),
                    func.coalesce(
                        func.sum(Transaction.amount).filter(Transaction.type == "income"),
                        Decimal("0.00"),
                    ).label("total_income"),
                    func.coalesce(
                        func.sum(Transaction.amount).filter(Transaction.type == "expense"),
                        Decimal("0.00"),
                    ).label("total_expenses"),
                    maintain_column_froms=True,
                )
            )
            .mappings()
            .one()
        )
        return dict(row)

    def paged(
        self,
        page,
        limit=50,
        type=None,
        category=None,
        date_from=None,
        date_to=None,
        q="",
        sort="desc",
    ) -> dict:
        statement = self._filtered_statement(type, category, date_from, date_to, q)
        totals = self.session.execute(
            statement.with_only_columns(
                func.count().label("total"),
                func.coalesce(
                    func.sum(
                        case(
                            (Transaction.type == "income", Transaction.amount),
                            else_=Decimal("0.00"),
                        )
                    ),
                    Decimal("0.00"),
                ).label("total_income"),
                func.coalesce(
                    func.sum(
                        case(
                            (Transaction.type == "expense", Transaction.amount),
                            else_=Decimal("0.00"),
                        )
                    ),
                    Decimal("0.00"),
                ).label("total_expenses"),
                maintain_column_froms=True,
            )
        ).one()
        total_pages = max(1, (totals.total + limit - 1) // limit)
        page = min(page, total_pages)
        items = list(
            self.session.scalars(
                self._ordered(statement, sort).offset((page - 1) * limit).limit(limit)
            )
        )
        return {
            "items": items,
            "page": page,
            "limit": limit,
            "total": totals.total,
            "total_pages": total_pages,
            "total_income": totals.total_income,
            "total_expenses": totals.total_expenses,
        }

    def list(
        self,
        type: TransactionType | None = None,
        category: str | None = None,
        date_from: Date | None = None,
        date_to: Date | None = None,
        cursor: str | None = None,
        limit: int = 50,
        q: str = "",
        sort: str = "desc",
    ) -> tuple[list[Transaction], str | None]:
        filters = {
            "type": type,
            "category": category,
            "date_from": date_from.isoformat() if date_from else None,
            "date_to": date_to.isoformat() if date_to else None,
        }
        if q:
            filters["q"] = q
        if sort != "desc":
            filters["sort"] = sort
        statement = self._filtered_statement(type, category, date_from, date_to, q)
        if cursor is not None:
            cursor_date, cursor_id = self._decode_cursor(cursor, filters)
            position = tuple_(Transaction.date, Transaction.id)
            boundary = tuple_(cursor_date, cursor_id)
            statement = statement.where(
                position > boundary if sort == "asc" else position < boundary
            )
        statement = self._ordered(statement, sort).limit(limit + 1)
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
                base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
            )
        return items, next_cursor

    @staticmethod
    def _decode_cursor(cursor: str, filters: dict) -> tuple[Date, UUID]:
        try:
            raw = base64.b64decode(cursor + "=" * (-len(cursor) % 4), altchars=b"-_", validate=True)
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
            raise AppError(
                "invalid_cursor",
                "Invalid cursor for the selected filters.",
                field="cursor",
            ) from None
