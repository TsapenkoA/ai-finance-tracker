from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.assistant import ask_assistant
from app.ai.assistant_schemas import AssistantRequest, AssistantResponse
from app.ai.client import GeminiClient
from app.ai.routes import get_client
from app.ai.schemas import current_date
from app.db.session import get_session

router = APIRouter(tags=["assistant"])


@router.post("/assistant", response_model=AssistantResponse)
def assistant(
    data: AssistantRequest,
    client: Annotated[GeminiClient, Depends(get_client)],
    session: Annotated[Session, Depends(get_session)],
    today: Annotated[date, Depends(current_date)],
):
    return ask_assistant(data, today, client, session)
