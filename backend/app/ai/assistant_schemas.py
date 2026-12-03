from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.analytics.schemas import (
    ComparisonResponse,
    DashboardResponse,
    Month,
    Totals,
    current_month,
)

Intent = Literal[
    "largest", "category", "comparison", "balance", "summary", "unsupported"
]


class AssistantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: str = Field(min_length=1, max_length=500)
    period: Literal["all"] | Month = Field(default_factory=current_month)


class LocalizedTemplates(BaseModel):
    model_config = ConfigDict(extra="forbid")

    period: str
    expenses: str
    income: str
    balance: str
    category: str
    comparison: str
    empty: str
    unsupported: str
    unavailable: str


class QuestionPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    intent: Intent
    month: Literal["all"] | Month | None
    compare_to: Month | None
    category: (
        Literal[
            "Food",
            "Transport",
            "Housing",
            "Utilities",
            "Health",
            "Entertainment",
            "Shopping",
            "Education",
            "Other",
        ]
        | None
    )
    language: str = Field(min_length=2, max_length=40)
    templates: LocalizedTemplates


class Fact(BaseModel):
    id: str
    text: str


class AnswerSentence(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fact_id: str
    text: str = Field(min_length=1, max_length=800)


class ModelAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sentences: list[AnswerSentence] = Field(min_length=1, max_length=4)


class AssistantDataUsed(BaseModel):
    captured_at: datetime
    intent: Intent
    category: str | None = None
    dashboard: DashboardResponse | None = None
    comparison: ComparisonResponse | None = None
    comparison_totals: Totals | None = None
    facts: list[Fact] = []


class AssistantResponse(BaseModel):
    answer: str
    period: str
    data_used: AssistantDataUsed
    status: Literal["answered", "no_data", "unsupported", "ai_unavailable"]
    answer_source: Literal["gemini", "template"]
