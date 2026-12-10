import logging
import re
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import (
    DBAPIError,
    DisconnectionError,
    InterfaceError,
    OperationalError,
    SQLAlchemyError,
    TimeoutError,
)
from starlette.exceptions import HTTPException

from app.errors import AppError
from app.transactions.domain import DomainError

logger = logging.getLogger(__name__)


class FieldError(BaseModel):
    field: str
    message: str


class ProblemResponse(BaseModel):
    code: str
    message: str
    fields: list[FieldError] = []


STATUS = {
    "transaction_not_found": 404,
    "creation_not_found": 404,
    "transaction_conflict": 409,
    "idempotency_conflict": 409,
    "transaction_deleted": 410,
    "ai_unavailable": 503,
    "ai_invalid_response": 502,
    "rate_limited": 429,
}


def error_response(status: int, code: str, message: str, fields=None, request_id=None):
    headers = {"X-Request-ID": request_id} if request_id else {}
    if status == 429:
        headers["Retry-After"] = "60"
    return JSONResponse(
        status_code=status,
        content={"code": code, "message": message, "fields": fields or []},
        headers=headers,
    )


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def application_error(request: Request, error: AppError):
        fields = [{"field": error.field, "message": error.message}] if error.field else []
        return error_response(STATUS.get(error.code, 422), error.code, error.message, fields)

    @app.exception_handler(DomainError)
    async def domain_error(request: Request, error: DomainError):
        return error_response(
            422, "validation_error", str(error), [{"field": error.field, "message": str(error)}]
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError):
        fields = []
        for detail in error.errors():
            cause = detail.get("ctx", {}).get("error")
            location = ".".join(
                str(part) for part in detail["loc"] if part not in ("body", "query", "path")
            )
            fields.append(
                {
                    "field": location or (cause.field if isinstance(cause, DomainError) else ""),
                    "message": detail["msg"],
                }
            )
        return error_response(422, "validation_error", "Invalid request data.", fields)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, error: HTTPException):
        result = error_response(
            error.status_code,
            "not_found" if error.status_code == 404 else "http_error",
            str(error.detail),
        )
        result.headers.update(error.headers or {})
        return result

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request: Request, error: SQLAlchemyError):
        request_id = uuid4().hex
        state = getattr(getattr(error, "orig", None), "sqlstate", None)
        state = state if isinstance(state, str) and re.fullmatch(r"[A-Z0-9]{5}", state) else None
        unavailable = (
            isinstance(error, (TimeoutError, InterfaceError, DisconnectionError))
            or (isinstance(error, OperationalError) and state is None)
            or (
                isinstance(error, DBAPIError)
                and (error.connection_invalidated or (state is not None and state.startswith("08")))
            )
        )
        logger.error(
            "database_failure request_id=%s error_type=%s sqlstate=%s",
            request_id,
            type(error).__name__,
            state,
        )
        return error_response(
            503 if unavailable else 500,
            "database_unavailable" if unavailable else "internal_error",
            "Database is unavailable. Please try again."
            if unavailable
            else "An unexpected error occurred. Please try again.",
            request_id=request_id,
        )

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, error: Exception):
        request_id = uuid4().hex
        logger.error(
            "request_failure request_id=%s error_type=%s", request_id, type(error).__name__
        )
        return error_response(
            500,
            "internal_error",
            "An unexpected error occurred. Please try again.",
            request_id=request_id,
        )
