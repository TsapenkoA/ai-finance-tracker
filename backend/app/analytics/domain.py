import calendar
import re
from datetime import date
from typing import Annotated

from pydantic import BeforeValidator


def validate_month(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}", value):
        raise ValueError("Use a valid month in YYYY-MM format.")
    try:
        date.fromisoformat(f"{value}-01")
    except ValueError:
        raise ValueError("Use a valid month in YYYY-MM format.") from None
    return value


def month_bounds(month: str) -> tuple[date, date]:
    start = date.fromisoformat(f"{month}-01")
    return start, start.replace(day=calendar.monthrange(start.year, start.month)[1])


Month = Annotated[str, BeforeValidator(validate_month)]
