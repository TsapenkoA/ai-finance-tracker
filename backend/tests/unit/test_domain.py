from datetime import date, datetime
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.transactions.domain import (
    CATEGORIES,
    DomainError,
    TransactionData,
    TransactionSource,
    TransactionType,
    validate_amount,
    validate_date,
    validate_description,
)
from app.transactions.schemas import TransactionCreate, TransactionUpdate


@pytest.mark.parametrize(
    "value",
    [
        "0",
        "-0.01",
        "1.001",
        "1.000",
        "1000000000000.00",
        "NaN",
        "Infinity",
        "-Infinity",
        "coffee",
        "",
        True,
        0.1,
        None,
    ],
)
def test_invalid_amounts_are_rejected_without_rounding(value):
    with pytest.raises(DomainError):
        validate_amount(value)


@pytest.mark.parametrize(
    "value, expected",
    [
        ("0.01", "0.01"),
        (5, "5.00"),
        ("24.5", "24.50"),
        (Decimal("999999999999.99"), "999999999999.99"),
    ],
)
def test_amounts_remain_exact_decimals(value, expected):
    result = validate_amount(value)
    assert result == Decimal(expected)
    assert str(result) == expected


@pytest.mark.parametrize(
    "value",
    [
        "2026-02-30",
        "20261001",
        "2026-10-01T00:00:00",
        datetime(2026, 10, 1),
        1790812800,
        None,
    ],
)
def test_dates_reject_invalid_values_and_time_components(value):
    with pytest.raises(DomainError):
        validate_date(value)


def test_dates_allow_leap_days_and_future_dates():
    assert validate_date("2028-02-29") == date(2028, 2, 29)
    assert validate_date(date(2099, 1, 1)) == date(2099, 1, 1)


@pytest.mark.parametrize("value", ["", " \n\t ", "x" * 256, 42, None])
def test_invalid_descriptions_are_rejected(value):
    with pytest.raises(DomainError):
        validate_description(value)


def test_description_is_trimmed_and_length_is_preserved():
    assert validate_description(" Coffee \n") == "Coffee"
    assert validate_description("x" * 255) == "x" * 255


@pytest.mark.parametrize("type, categories", CATEGORIES.items())
def test_all_categories_match_their_type(type, categories):
    for category in categories:
        transaction = TransactionData(type, "5.00", "2026-10-01", "Coffee", category)
        assert transaction.category == category


@pytest.mark.parametrize(
    "type, category", [("expense", "Other"), ("income", "Other income")]
)
def test_missing_category_uses_type_default(type, category):
    transaction = TransactionData(type, "5.00", "2026-10-01", "Entry")
    assert transaction.category == category
    assert transaction.source == TransactionSource.MANUAL


@pytest.mark.parametrize(
    "changes",
    [
        {"type": "transfer"},
        {"category": "Salary"},
        {"category": "Unknown"},
        {"source": "import"},
        {"source": None},
    ],
)
def test_domain_rejects_invalid_type_category_and_source(changes):
    values = {
        "type": TransactionType.EXPENSE,
        "amount": "5.00",
        "date": "2026-10-01",
        "description": "Coffee",
    }
    with pytest.raises(DomainError):
        TransactionData(**(values | changes))


def test_create_defaults_to_today_and_does_not_accept_source():
    values = {"type": "expense", "amount": "5.00", "description": "Coffee"}
    assert TransactionCreate(**values).date == date.today()
    with pytest.raises(ValidationError):
        TransactionCreate(**values, source="ai")


@pytest.mark.parametrize(
    "values",
    [
        {},
        {"amount": None},
        {"category": None},
        {"date": None},
        {"description": None},
        {"type": None},
        {"source": "ai"},
        {"id": "changed"},
    ],
)
def test_patch_rejects_empty_null_and_system_fields(values):
    with pytest.raises(ValidationError):
        TransactionUpdate(**values)
