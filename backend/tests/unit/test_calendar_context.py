from datetime import UTC, date, datetime

import pytest
from starlette.requests import Request

from app.ai import schemas
from app.api.errors import ApiError


class FrozenDateTime(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 31, 23, 30, tzinfo=UTC).astimezone(tz)


@pytest.mark.parametrize("offset,expected", [
    ("60", date(2027, 1, 1)),
    ("840", date(2027, 1, 1)),
    ("-720", date(2026, 12, 31)),
    ("0", date(2026, 12, 31)),
])
def test_calendar_date_uses_the_browser_offset(monkeypatch, offset, expected):
    monkeypatch.setattr(schemas, "datetime", FrozenDateTime)
    request = Request({"type": "http", "headers": [(b"x-timezone-offset", offset.encode())]})
    assert schemas.current_date(request) == expected


@pytest.mark.parametrize("offset", ["invalid", "60.5", "841", "-721", ""])
def test_invalid_calendar_offset_is_rejected(offset):
    request = Request({"type": "http", "headers": [(b"x-timezone-offset", offset.encode())]})
    with pytest.raises(ApiError) as error:
        schemas.current_date(request)
    assert error.value.status_code == 422


def test_missing_offset_uses_utc(monkeypatch):
    monkeypatch.setattr(schemas, "datetime", FrozenDateTime)
    assert schemas.current_date(Request({"type": "http", "headers": []})) == date(2026, 12, 31)
