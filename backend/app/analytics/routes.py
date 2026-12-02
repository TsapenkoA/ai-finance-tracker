from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.analytics.schemas import (
    ComparisonQuery,
    ComparisonResponse,
    DashboardQuery,
    DashboardResponse,
    MonthlyQuery,
    MonthlyResponse,
)
from app.analytics.service import AnalyticsService
from app.db.session import get_session

router = APIRouter(tags=["analytics"])


def get_service(session: Annotated[Session, Depends(get_session)]) -> AnalyticsService:
    return AnalyticsService(session)


Service = Annotated[AnalyticsService, Depends(get_service)]


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(query: Annotated[DashboardQuery, Query()], service: Service):
    return service.dashboard(query.month)


@router.get("/analytics/monthly", response_model=MonthlyResponse)
def get_monthly(query: Annotated[MonthlyQuery, Query()], service: Service):
    return service.monthly(query.month)


@router.get("/analytics/comparison", response_model=ComparisonResponse)
def get_comparison(query: Annotated[ComparisonQuery, Query()], service: Service):
    return service.comparison(query.month, query.compare_to)
