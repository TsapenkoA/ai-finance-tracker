from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.assistant.schemas import AssistantRequest, AssistantResponse
from app.assistant.service import ask_assistant
from app.infrastructure.calendar import today as current_date
from app.infrastructure.database import get_session
from app.infrastructure.deps import get_client
from app.infrastructure.gemini import GeminiClient
from app.infrastructure.rate_limit import ai_limit

router = APIRouter(tags=["assistant"])


@router.post("/assistant", response_model=AssistantResponse, dependencies=[Depends(ai_limit)])
def assistant(
    data: AssistantRequest,
    client: Annotated[GeminiClient, Depends(get_client)],
    session: Annotated[Session, Depends(get_session)],
    today: Annotated[date, Depends(current_date)],
):
    return ask_assistant(data, today, client, session)
