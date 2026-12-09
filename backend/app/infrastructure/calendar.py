from contextvars import ContextVar
from datetime import datetime
from zoneinfo import ZoneInfo

app_zone: ContextVar[ZoneInfo] = ContextVar("app_zone", default=ZoneInfo("UTC"))


def today():
    return datetime.now(app_zone.get()).date()


def current_month() -> str:
    return today().strftime("%Y-%m")
