from contextlib import asynccontextmanager
from zoneinfo import ZoneInfo

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine

from app.infrastructure.calendar import app_zone
from app.infrastructure.config import Settings
from app.infrastructure.errors import register_error_handlers
from app.infrastructure.gemini import GeminiClient
from app.infrastructure.rate_limit import AiRateLimit
from app.router import router


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = create_engine(
            str(settings.database_url),
            pool_pre_ping=True,
            connect_args={"connect_timeout": 3},
        )
        app.state.engine = engine
        app.state.gemini = GeminiClient(settings)
        app.state.ai_limit = AiRateLimit(settings.ai_requests_per_minute)
        try:
            yield
        finally:
            app.state.gemini.close()
            engine.dispose()

    app = FastAPI(title="AI Finance Tracker", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Idempotency-Key"],
        expose_headers=["X-Request-ID", "Retry-After"],
    )

    @app.middleware("http")
    async def calendar_context(request, call_next):
        token = app_zone.set(ZoneInfo(settings.app_timezone))
        try:
            return await call_next(request)
        finally:
            app_zone.reset(token)

    app.include_router(router)
    register_error_handlers(app)
    return app


app = create_app()
