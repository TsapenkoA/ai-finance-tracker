from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

from app.transactions.domain import DomainError


class ApiError(Exception):
    def __init__(
        self, code: str, message: str, status_code: int = 422, field: str | None = None
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.field = field


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def handle_api_error(request: Request, error: ApiError):
        fields = (
            [{"field": error.field, "message": error.message}] if error.field else []
        )
        return JSONResponse(
            status_code=error.status_code,
            content={"code": error.code, "message": error.message, "fields": fields},
        )

    @app.exception_handler(DomainError)
    async def handle_domain_error(request: Request, error: DomainError):
        return JSONResponse(
            status_code=422,
            content={
                "code": "validation_error",
                "message": str(error),
                "fields": [{"field": error.field, "message": str(error)}],
            },
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, error: RequestValidationError):
        fields = []
        for detail in error.errors():
            cause = detail.get("ctx", {}).get("error")
            location = ".".join(
                str(part)
                for part in detail["loc"]
                if part not in ("body", "query", "path")
            )
            field = location or (cause.field if isinstance(cause, DomainError) else "")
            fields.append({"field": field, "message": detail["msg"]})
        return JSONResponse(
            status_code=422,
            content={
                "code": "validation_error",
                "message": "Invalid request data.",
                "fields": fields,
            },
        )

    @app.exception_handler(HTTPException)
    async def handle_http_error(request: Request, error: HTTPException):
        return JSONResponse(
            status_code=error.status_code,
            content={
                "code": "not_found" if error.status_code == 404 else "http_error",
                "message": str(error.detail),
                "fields": [],
            },
            headers=error.headers,
        )

    @app.exception_handler(SQLAlchemyError)
    async def handle_database_error(request: Request, error: SQLAlchemyError):
        return JSONResponse(
            status_code=503,
            content={
                "code": "database_unavailable",
                "message": "Database is unavailable. Please try again.",
                "fields": [],
            },
        )
