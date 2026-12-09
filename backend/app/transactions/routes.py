from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Query, Response, status

from app.infrastructure.database import read_snapshot
from app.transactions.deps import Service
from app.transactions.domain import CATEGORIES
from app.transactions.schemas import (
    CreationStatus,
    TransactionCreate,
    TransactionList,
    TransactionListQuery,
    TransactionPagedList,
    TransactionResponse,
    TransactionUpdate,
)

router = APIRouter(tags=["transactions"])


@router.get("/categories", response_model=dict[str, list[str]])
def get_categories():
    return CATEGORIES


@router.get("/transactions", response_model=TransactionPagedList | TransactionList)
def list_transactions(query: Annotated[TransactionListQuery, Query()], service: Service):
    with read_snapshot(service.session):
        return service.list(query)


@router.post(
    "/transactions",
    response_model=TransactionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_transaction(
    data: TransactionCreate,
    response: Response,
    service: Service,
    idempotency_key: Annotated[UUID | None, Header()] = None,
):
    transaction = service.create(data, request_id=idempotency_key)
    response.headers["Location"] = f"/api/v1/transactions/{transaction.id}"
    return transaction


@router.get("/transactions/{transaction_id}", response_model=TransactionResponse)
def get_transaction(transaction_id: UUID, service: Service):
    return service.get(transaction_id)


@router.patch("/transactions/{transaction_id}", response_model=TransactionResponse)
def update_transaction(transaction_id: UUID, data: TransactionUpdate, service: Service):
    return service.update(transaction_id, data)


@router.delete("/transactions/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: UUID,
    service: Service,
    expected_version: Annotated[int, Query(ge=1)],
):
    service.delete(transaction_id, expected_version)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/transaction-creations/{request_id}", response_model=CreationStatus)
def creation_status(request_id: UUID, service: Service):
    return service.creation_status(request_id)
