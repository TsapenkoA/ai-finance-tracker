from fastapi import APIRouter

from app.analytics.routes import router as analytics_router
from app.assistant.routes import router as assistant_router
from app.drafts.routes import router as ai_router
from app.infrastructure.errors import ProblemResponse
from app.infrastructure.health import router as health_router
from app.transactions.routes import router as transactions_router

router = APIRouter(
    prefix="/api/v1",
    responses={
        code: {"model": ProblemResponse} for code in (400, 404, 409, 410, 422, 429, 500, 502, 503)
    },
)
router.include_router(health_router)
router.include_router(transactions_router)
router.include_router(analytics_router)
router.include_router(ai_router)
router.include_router(assistant_router)
