from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.transactions.domain import TransactionType


class ModelResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["single", "multiple", "unsupported_currency"]
    currency: str | None
    type: TransactionType | None
    amount: str | None
    category: str | None
    date: str | None
    description: str | None
