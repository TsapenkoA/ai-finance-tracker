from fastapi import APIRouter

from app.ai.assistant_routes import router as assistant_router
from app.ai.routes import router as ai_router
from app.analytics.routes import router as analytics_router
from app.api.health import router as health_router
from app.transactions.routes import router as transactions_router

router = APIRouter(prefix="/api/v1")
router.include_router(health_router)
router.include_router(transactions_router)
router.include_router(analytics_router)
router.include_router(ai_router)
router.include_router(assistant_router)
