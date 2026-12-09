from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.analytics.domain import month_bounds
from app.transactions.model import Transaction


class AnalyticsRepository:
    def __init__(self, session: Session):
        self.session = session

    @staticmethod
    def _period(statement, month: str):
        if month == "all":
            return statement
        start, end = month_bounds(month)
        return statement.where(Transaction.date >= start, Transaction.date <= end)

    def totals(self, month: str) -> dict:
        income = func.coalesce(
            func.sum(Transaction.amount).filter(Transaction.type == "income"),
            Decimal("0.00"),
        )
        expenses = func.coalesce(
            func.sum(Transaction.amount).filter(Transaction.type == "expense"),
            Decimal("0.00"),
        )
        statement = select(
            income.label("total_income"),
            expenses.label("total_expenses"),
            (income - expenses).label("balance"),
            func.count().label("total_transactions"),
            func.count().filter(Transaction.type == "expense").label("expense_transactions"),
        ).select_from(Transaction)
        return dict(self.session.execute(self._period(statement, month)).mappings().one())

    def categories(self, month: str) -> dict[str, Decimal]:
        statement = (
            select(
                Transaction.category.label("category"), func.sum(Transaction.amount).label("amount")
            )
            .where(Transaction.type == "expense")
            .group_by(Transaction.category)
        )
        return {
            row["category"]: row["amount"]
            for row in self.session.execute(self._period(statement, month)).mappings()
        }

    def balance_series(self, month: str) -> list[dict]:
        signed_amount = case(
            (Transaction.type == "income", Transaction.amount),
            else_=-Transaction.amount,
        )
        daily = self._period(
            select(Transaction.date, func.sum(signed_amount).label("change")).group_by(
                Transaction.date
            ),
            month,
        ).subquery()
        statement = select(
            daily.c.date,
            func.sum(daily.c.change).over(order_by=daily.c.date).label("balance"),
        ).order_by(daily.c.date)
        return [dict(row) for row in self.session.execute(statement).mappings()]
