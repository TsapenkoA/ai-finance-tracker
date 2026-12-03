from datetime import date

from pydantic import ValidationError

from app.ai.client import GeminiClient, unavailable
from app.ai.schemas import ParseResponse, TransactionDraft
from app.api.errors import ApiError
from app.transactions.domain import DomainError


def parse_transaction(text: str, today: date, client: GeminiClient) -> ParseResponse:
    result = client.parse(text, today)
    if result.status == "multiple":
        raise ApiError("multiple_transactions", "Please add one transaction at a time.")
    if result.status == "unsupported_currency" or result.currency not in (None, "USD"):
        raise ApiError("unsupported_currency", "Only USD is supported.")
    try:
        draft = TransactionDraft.model_validate(
            {
                "type": result.type,
                "amount": result.amount,
                "category": result.category or "",
                "date": result.date or today,
                "description": result.description,
            }
        )
    except ValidationError, DomainError:
        raise unavailable() from None
    return ParseResponse(
        draft=draft,
        message=(
            "Could not determine the amount. Please enter it manually."
            if draft.amount is None
            else None
        ),
    )
