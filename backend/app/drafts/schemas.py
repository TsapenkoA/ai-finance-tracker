from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.transactions.domain import CATEGORIES, DEFAULT_CATEGORIES, TransactionType
from app.transactions.schemas import Amount, Description, TransactionDate


class ParseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    text: str = Field(min_length=1, max_length=500)


class TransactionDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: TransactionType
    amount: Amount | None
    category: str
    date: TransactionDate
    description: Description

    @model_validator(mode="after")
    def normalize_category(self) -> Self:
        self.category = next(
            (
                name
                for name in CATEGORIES[self.type]
                if name.casefold() == self.category.strip().casefold()
            ),
            DEFAULT_CATEGORIES[self.type],
        )
        return self


class ParseResponse(BaseModel):
    draft: TransactionDraft
    message: str | None = None
