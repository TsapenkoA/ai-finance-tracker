from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel
from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.infrastructure.calendar import today
from app.infrastructure.database import get_engine

router = APIRouter()


class CalendarResponse(BaseModel):
    today: date
    currency: Literal["USD"] = "USD"


@router.get("/calendar", response_model=CalendarResponse, tags=["configuration"])
def get_calendar():
    return CalendarResponse(today=today())


class HealthResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    database: Literal["ok", "unavailable"]


@router.get("/health", response_model=HealthResponse, tags=["health"])
def get_health(
    response: Response,
    engine: Annotated[Engine, Depends(get_engine)],
) -> HealthResponse:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(status="unavailable", database="unavailable")

    return HealthResponse(status="ok", database="ok")
