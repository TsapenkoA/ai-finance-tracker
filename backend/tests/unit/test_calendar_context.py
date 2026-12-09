from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import pytest

from app.analytics.schemas import DashboardQuery
from app.infrastructure import calendar
from app.infrastructure.config import Settings
from app.transactions.schemas import TransactionCreate


class FrozenDateTime(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 31, 23, 30, tzinfo=UTC).astimezone(tz)


@pytest.mark.parametrize(
    "zone,expected",
    [
        ("Europe/Berlin", date(2027, 1, 1)),
        ("Asia/Tokyo", date(2027, 1, 1)),
        ("America/Los_Angeles", date(2026, 12, 31)),
        ("UTC", date(2026, 12, 31)),
    ],
)
def test_one_app_calendar_drives_defaults_and_ai_context(monkeypatch, zone, expected):
    monkeypatch.setattr(calendar, "datetime", FrozenDateTime)
    token = calendar.app_zone.set(ZoneInfo(zone))
    try:
        assert calendar.today() == expected
        assert (
            TransactionCreate(type="income", amount="1.00", description="Salary").date == expected
        )
        assert DashboardQuery().month == expected.strftime("%Y-%m")
    finally:
        calendar.app_zone.reset(token)


def test_invalid_app_timezone_is_rejected():
    with pytest.raises(ValueError):
        Settings(_env_file=None, app_timezone="Unknown/Zone")
