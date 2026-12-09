from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from app.infrastructure.calendar import today
from app.transactions.domain import (
    CATEGORIES,
    DomainError,
    TransactionSource,
    TransactionType,
    validate_amount,
    validate_category,
    validate_date,
    validate_description,
)

Amount = Annotated[Decimal, BeforeValidator(validate_amount)]
TransactionDate = Annotated[Date, BeforeValidator(validate_date)]
Description = Annotated[str, BeforeValidator(validate_description)]


class TransactionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: TransactionType
    amount: Amount
    description: Description
    date: TransactionDate = Field(default_factory=today)
    category: str | None = None

    @model_validator(mode="after")
    def check_category(self) -> Self:
        self.category = validate_category(self.type, self.category)
        return self


class TransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: TransactionType | None = None
    amount: Amount | None = None
    date: TransactionDate | None = None
    description: Description | None = None
    category: str | None = None
    expected_version: int = Field(ge=1)

    @model_validator(mode="after")
    def check_fields(self) -> Self:
        if not self.model_fields_set - {"expected_version"}:
            raise ValueError("Provide at least one field to update.")
        for field in self.model_fields_set:
            if getattr(self, field) is None:
                raise DomainError("Field cannot be null.", field)
        return self


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: TransactionType
    amount: Decimal
    date: Date
    description: str
    category: str
    source: TransactionSource
    created_at: datetime
    updated_at: datetime
    version: int


class CreationStatus(BaseModel):
    status: Literal["saved", "not_saved", "deleted"]
    transaction: TransactionResponse | None = None


class TransactionList(BaseModel):
    items: list[TransactionResponse]
    next_cursor: str | None
    total: int
    total_income: Decimal
    total_expenses: Decimal


class TransactionPagedList(BaseModel):
    items: list[TransactionResponse]
    page: int
    limit: int
    total: int
    total_pages: int
    total_income: Decimal
    total_expenses: Decimal

    @field_serializer("total_income", "total_expenses")
    def serialize_money(self, value: Decimal) -> str:
        return format(value, ".2f")


class TransactionListQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: TransactionType | None = None
    category: str | None = None
    date_from: TransactionDate | None = None
    date_to: TransactionDate | None = None
    cursor: str | None = Field(default=None, max_length=1024)
    limit: int = Field(default=50, ge=1, le=100)
    page: int | None = Field(default=None, ge=1, le=1_000_000)
    q: str = Field(default="", max_length=255)
    sort: Literal["asc", "desc"] = "desc"

    @field_validator("q")
    @classmethod
    def trim_search(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def check_filters(self) -> Self:
        if self.page is not None and self.cursor is not None:
            raise DomainError("Use either page or cursor pagination.", "page")
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise DomainError("End date must not be earlier than start date.", "date_to")
        if self.category is not None:
            if self.type is not None:
                validate_category(self.type, self.category)
            elif not any(self.category in categories for categories in CATEGORIES.values()):
                raise DomainError("Unknown category.", "category")
        return self
