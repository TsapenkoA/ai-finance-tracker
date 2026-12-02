import calendar
import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, PlainSerializer


def validate_month(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}", value):
        raise ValueError("Use a valid month in YYYY-MM format.")
    try:
        date.fromisoformat(f"{value}-01")
    except ValueError:
        raise ValueError("Use a valid month in YYYY-MM format.") from None
    return value


def current_month() -> str:
    return date.today().strftime("%Y-%m")


def month_bounds(month: str) -> tuple[date, date]:
    start = date.fromisoformat(f"{month}-01")
    return start, start.replace(day=calendar.monthrange(start.year, start.month)[1])


Month = Annotated[str, BeforeValidator(validate_month)]
Money = Annotated[
    Decimal, PlainSerializer(lambda value: format(value, ".2f"), return_type=str)
]
Percent = Annotated[
    Decimal, PlainSerializer(lambda value: format(value, ".1f"), return_type=str)
]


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
