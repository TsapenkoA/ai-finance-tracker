import re
from datetime import date

from pydantic import ValidationError

from app.drafts.schemas import ParseResponse, TransactionDraft
from app.errors import AppError
from app.infrastructure.gemini import GeminiClient, invalid_response
from app.transactions.domain import DomainError


def parse_transaction(text: str, today: date, client: GeminiClient) -> ParseResponse:
    if re.search(
        r"[€£₴¥₽₹₿]|\b(?:EUR|GBP|UAH|JPY|CNY|CAD|AUD|CHF|PLN|RUB|INR)\b|(?:CA|AU)\$",
        text,
        re.IGNORECASE,
    ):
        raise AppError("unsupported_currency", "Only USD is supported.")
    result = client.parse(text, today)
    if result.status == "multiple":
        raise AppError("multiple_transactions", "Please add one transaction at a time.")
    if result.status == "unsupported_currency" or (
        result.currency and result.currency.strip().upper() != "USD"
    ):
        raise AppError("unsupported_currency", "Only USD is supported.")
    try:
        draft = TransactionDraft.model_validate(
            {
                "type": result.type,
                "amount": result.amount,
                "category": result.category or "",
                "date": result.date or today,
                "description": result.description.strip()[:255]
                if result.description
                else result.description,
            }
        )
    except (ValidationError, DomainError):
        raise invalid_response() from None
    return ParseResponse(
        draft=draft,
        message=(
            "Could not determine the amount. Please enter it manually."
            if draft.amount is None
            else None
        ),
    )
