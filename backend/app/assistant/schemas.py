from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.assistant.contracts import Month, ToolExecution
from app.infrastructure.calendar import current_month


class AssistantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=500)
    period: Literal["all"] | Month = Field(default_factory=current_month)


class AssistantDataUsed(BaseModel):
    captured_at: datetime
    tools: list[ToolExecution] = []


class AssistantResponse(BaseModel):
    answer: str
    period: str
    data_used: AssistantDataUsed
    status: Literal["answered", "no_data", "unsupported", "ai_unavailable", "ai_invalid_response"]
    answer_source: Literal["gemini", "template"]
