from decimal import Decimal

import pytest

from app.analytics.service import percentage


@pytest.mark.parametrize(
    "value,base,expected",
    [
        ("1", "3", "33.3"),
        ("0.05", "100", "0.1"),
        ("-0.05", "100", "-0.1"),
        ("-0.01", "100", "0.0"),
        ("1", "0", "0.0"),
    ],
)
def test_percentage_rounds_half_up_without_negative_zero(value, base, expected):
    assert str(percentage(Decimal(value), Decimal(base))) == expected
