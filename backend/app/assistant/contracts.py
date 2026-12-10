from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, JsonValue, field_validator

from app.analytics.domain import validate_month
from app.transactions.domain import CATEGORIES, TransactionType

Month = Annotated[str, BeforeValidator(validate_month)]


class PeriodArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    period: Literal["all"] | Month


class TopArgs(PeriodArgs):
    limit: int = Field(default=3, ge=1, le=3)


class CategoryArgs(PeriodArgs):
    category: str = Field(json_schema_extra={"enum": list(CATEGORIES[TransactionType.EXPENSE])})

    @field_validator("category")
    @classmethod
    def valid_category(cls, value: str) -> str:
        if value not in CATEGORIES[TransactionType.EXPENSE]:
            raise ValueError("Choose a recorded expense category.")
        return value


class CompareArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    month: Month
    base: Month | None = None
    category: str | None = Field(
        default=None, json_schema_extra={"enum": [*CATEGORIES[TransactionType.EXPENSE], None]}
    )

    @field_validator("category")
    @classmethod
    def valid_category(cls, value: str | None) -> str | None:
        return CategoryArgs.valid_category(value) if value is not None else None


class CategoryFact(BaseModel):
    category: str
    amount: str
    share_percent: str


class CategoryChange(BaseModel):
    category: str
    current: str
    previous: str
    difference: str
    change_percent: str


class ComparisonFact(BaseModel):
    month: str
    compare_to: str
    current: str
    previous: str
    difference: str
    change_percent: str
    base_transactions: int
    categories: list[CategoryChange]


class ToolResult(BaseModel):
    period: str
    total_income: str
    total_expenses: str
    balance: str
    total_transactions: int
    expense_transactions: int
    categories: list[CategoryFact] = []
    comparison: ComparisonFact | None = None
    formatted_values: list[str] = []


class ToolExecution(BaseModel):
    name: str
    arguments: dict[str, JsonValue]
    result: ToolResult | None = None
    error: str | None = None


class AnswerReview(BaseModel):
    model_config = ConfigDict(extra="forbid")
    approved: bool
    scope_supported: bool
    facts_match_question: bool
    fallback_template: str = Field(max_length=6000)
    refusal: str = Field(min_length=1, max_length=400)
    retry_message: str = Field(min_length=1, max_length=400)
