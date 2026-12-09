from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

from app.analytics.domain import Month
from app.infrastructure.calendar import current_month

Money = Annotated[Decimal, PlainSerializer(lambda value: format(value, ".2f"), return_type=str)]
Percent = Annotated[Decimal, PlainSerializer(lambda value: format(value, ".1f"), return_type=str)]


class DashboardQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    month: Literal["all"] | Month = Field(default_factory=current_month)


class MonthlyQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    month: Month = Field(default_factory=current_month)


class ComparisonQuery(MonthlyQuery):
    compare_to: Month | None = None


class Totals(BaseModel):
    total_income: Money
    total_expenses: Money
    balance: Money
    total_transactions: int
    expense_transactions: int


class CategorySpending(BaseModel):
    category: str
    amount: Money
    share_percent: Percent


class ExpenseChange(BaseModel):
    current: Money
    previous: Money
    difference: Money
    change_percent: Literal["new"] | Percent


class CategoryChange(ExpenseChange):
    category: str


class ComparisonResponse(ExpenseChange):
    month: str
    compare_to: str
    categories: list[CategoryChange]


class BalancePoint(BaseModel):
    date: date
    balance: Money


class DashboardResponse(Totals):
    month: str
    categories: list[CategorySpending]
    balance_series: list[BalancePoint]
    comparison: ComparisonResponse | None


class MonthlyResponse(BaseModel):
    month: str
    total_expenses: Money
    total_transactions: int
    expense_transactions: int
    categories: list[CategorySpending]
    top_categories: list[CategorySpending]
