from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Request, Response, status
from uuid import UUID

from app.ai.client import GeminiClient
from app.ai.parser import parse_transaction
from app.ai.schemas import ParseRequest, ParseResponse, current_date
from app.transactions.domain import TransactionSource
from app.transactions.routes import Service
from app.transactions.schemas import TransactionCreate, TransactionResponse

router = APIRouter(prefix="/ai", tags=["ai"])


def get_client(request: Request) -> GeminiClient:
    return GeminiClient(request.app.state.settings)


@router.post("/parse", response_model=ParseResponse)
def parse(
    data: ParseRequest,
    client: Annotated[GeminiClient, Depends(get_client)],
    today: Annotated[date, Depends(current_date)],
):
    return parse_transaction(data.text, today, client)


@router.post(
    "/confirm", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED
)
def confirm(
    data: TransactionCreate,
    response: Response,
    service: Service,
    idempotency_key: Annotated[UUID | None, Header()] = None,
):
    transaction = service.create(
        data, source=TransactionSource.AI, request_id=idempotency_key
    )
    response.headers["Location"] = f"/api/v1/transactions/{transaction.id}"
    return transaction
