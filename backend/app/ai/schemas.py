from datetime import date
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.transactions.domain import CATEGORIES, DEFAULT_CATEGORIES, TransactionType
from app.transactions.schemas import Amount, Description, TransactionDate


class ParseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: str = Field(min_length=1, max_length=500)


class ModelResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["single", "multiple", "unsupported_currency"]
    currency: str | None
    type: TransactionType | None
    amount: str | None
    category: str | None
    date: str | None
    description: str | None


class TransactionDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: TransactionType
    amount: Amount | None
    category: str
    date: TransactionDate
    description: Description

    @model_validator(mode="after")
    def normalize_category(self) -> Self:
        if self.category not in CATEGORIES[self.type]:
            self.category = DEFAULT_CATEGORIES[self.type]
        return self


class ParseResponse(BaseModel):
    draft: TransactionDraft
    message: str | None = None


def current_date() -> date:
    return date.today()
