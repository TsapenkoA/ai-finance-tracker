from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Response, status

from app.drafts.schemas import ParseRequest, ParseResponse
from app.drafts.service import parse_transaction
from app.infrastructure.calendar import today as current_date
from app.infrastructure.deps import get_client
from app.infrastructure.gemini import GeminiClient
from app.infrastructure.rate_limit import ai_limit
from app.transactions.deps import Service
from app.transactions.domain import TransactionSource
from app.transactions.schemas import TransactionCreate, TransactionResponse

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/parse", response_model=ParseResponse, dependencies=[Depends(ai_limit)])
def parse(
    data: ParseRequest,
    client: Annotated[GeminiClient, Depends(get_client)],
    today: Annotated[date, Depends(current_date)],
):
    return parse_transaction(data.text, today, client)


@router.post("/confirm", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED)
def confirm(
    data: TransactionCreate,
    response: Response,
    service: Service,
    idempotency_key: Annotated[UUID | None, Header()] = None,
):
    transaction = service.create(data, source=TransactionSource.AI, request_id=idempotency_key)
    response.headers["Location"] = f"/api/v1/transactions/{transaction.id}"
    return transaction
