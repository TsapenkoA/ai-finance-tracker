from dataclasses import dataclass
from datetime import date as Date
from datetime import datetime
from decimal import Decimal, InvalidOperation
from enum import StrEnum


class DomainError(ValueError):
    def __init__(self, message: str, field: str):
        super().__init__(message)
        self.field = field


class TransactionType(StrEnum):
    INCOME = "income"
    EXPENSE = "expense"


class TransactionSource(StrEnum):
    MANUAL = "manual"
    AI = "ai"


CATEGORIES = {
    TransactionType.EXPENSE: (
        "Food",
        "Transport",
        "Housing",
        "Utilities",
        "Health",
        "Entertainment",
        "Shopping",
        "Education",
        "Other",
    ),
    TransactionType.INCOME: ("Salary", "Other income"),
}
DEFAULT_CATEGORIES = {
    TransactionType.EXPENSE: "Other",
    TransactionType.INCOME: "Other income",
}
MAX_AMOUNT = Decimal("999999999999.99")


def validate_amount(value: object) -> Decimal:
    if isinstance(value, bool) or not isinstance(value, (str, int, Decimal)):
        raise DomainError("Use a decimal string for the amount.", "amount")
    try:
        amount = Decimal(value)
    except InvalidOperation:
        raise DomainError("Enter a valid amount.", "amount") from None
    if not amount.is_finite() or not Decimal("0") < amount <= MAX_AMOUNT:
        raise DomainError(f"Amount must be greater than 0 and at most {MAX_AMOUNT}.", "amount")
    exponent = amount.as_tuple().exponent
    if not isinstance(exponent, int) or exponent < -2:
        raise DomainError("Amount must have at most two decimal places.", "amount")
    return amount.quantize(Decimal("0.01"))


def validate_date(value: object) -> Date:
    if isinstance(value, Date) and not isinstance(value, datetime):
        return value
    if isinstance(value, str) and len(value) == 10 and value[4] == value[7] == "-":
        try:
            return Date.fromisoformat(value)
        except ValueError:
            pass
    raise DomainError("Use a valid date in YYYY-MM-DD format.", "date")


def validate_description(value: object) -> str:
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 255:
        raise DomainError("Description must contain 1 to 255 characters.", "description")
    return value.strip()


def validate_category(transaction_type: TransactionType, category: str | None) -> str:
    if category is None:
        return DEFAULT_CATEGORIES[transaction_type]
    if category not in CATEGORIES[transaction_type]:
        raise DomainError("Category does not match the transaction type.", "category")
    return category


@dataclass(frozen=True)
class TransactionData:
    type: TransactionType
    amount: Decimal
    date: Date
    description: str
    category: str | None = None
    source: TransactionSource = TransactionSource.MANUAL

    def __post_init__(self):
        for field, enum in (("type", TransactionType), ("source", TransactionSource)):
            try:
                object.__setattr__(self, field, enum(getattr(self, field)))
            except (ValueError, TypeError):
                raise DomainError(f"Invalid transaction {field}.", field) from None
        object.__setattr__(self, "amount", validate_amount(self.amount))
        object.__setattr__(self, "date", validate_date(self.date))
        object.__setattr__(self, "description", validate_description(self.description))
        object.__setattr__(self, "category", validate_category(self.type, self.category))
