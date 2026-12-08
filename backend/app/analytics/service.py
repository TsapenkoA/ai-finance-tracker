from decimal import ROUND_HALF_UP, Decimal, localcontext

from sqlalchemy.orm import Session

from app.analytics.repository import AnalyticsRepository
from app.analytics.schemas import month_bounds
from app.api.errors import ApiError
from app.transactions.domain import CATEGORIES, TransactionType

ZERO = Decimal("0.00")


def percentage(value: Decimal, base: Decimal) -> Decimal:
    if not base:
        return Decimal("0.0")
    with localcontext() as context:
        context.prec = 50
        result = (value * 100 / base).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return abs(result) if not result else result


def expense_change(current: Decimal, previous: Decimal) -> dict:
    difference = current - previous
    return {
        "current": current,
        "previous": previous,
        "difference": difference,
        "change_percent": "new"
        if not previous and current > 0
        else percentage(difference, previous),
    }


def previous_month(month: str) -> str | None:
    start, _ = month_bounds(month)
    if start.month > 1:
        return f"{start.year:04d}-{start.month - 1:02d}"
    return f"{start.year - 1:04d}-12" if start.year > 1 else None


class AnalyticsService:
    def __init__(self, session: Session):
        self.session = session
        self.repository = AnalyticsRepository(session)

    @staticmethod
    def _spending(amounts: dict[str, Decimal], total: Decimal) -> list[dict]:
        return [
            {
                "category": category,
                "amount": amount,
                "share_percent": percentage(amount, total),
            }
            for category, amount in sorted(
                amounts.items(), key=lambda item: (-item[1], item[0])
            )
        ]

    def monthly(self, month: str) -> dict:
        totals = self.repository.totals(month)
        categories = self._spending(
            self.repository.categories(month), totals["total_expenses"]
        )
        return {
            "month": month,
            "total_expenses": totals["total_expenses"],
            "total_transactions": totals["total_transactions"],
            "expense_transactions": totals["expense_transactions"],
            "categories": categories,
            "top_categories": categories[:3],
        }

    def comparison(self, month: str, compare_to: str | None = None) -> dict:
        compare_to = compare_to or previous_month(month)
        if compare_to is None:
            raise ApiError(
                "validation_error",
                "Specify a valid comparison month.",
                field="compare_to",
            )
        current = self.repository.categories(month)
        previous = self.repository.categories(compare_to)
        categories = [
            {
                "category": category,
                **expense_change(
                    current.get(category, ZERO), previous.get(category, ZERO)
                ),
            }
            for category in CATEGORIES[TransactionType.EXPENSE]
        ]
        categories.sort(key=lambda item: (-abs(item["difference"]), item["category"]))
        return {
            "month": month,
            "compare_to": compare_to,
            **expense_change(sum(current.values(), ZERO), sum(previous.values(), ZERO)),
            "categories": categories,
        }

    def dashboard(self, month: str) -> dict:
        totals = self.repository.totals(month)
        return {
            "month": month,
            **totals,
            "categories": self._spending(
                self.repository.categories(month), totals["total_expenses"]
            ),
            "balance_series": self.repository.balance_series(month),
            "comparison": self.comparison(month)
            if month != "all" and previous_month(month)
            else None,
        }
