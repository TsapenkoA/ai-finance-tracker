from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.infrastructure.database import get_session
from app.transactions.service import TransactionService


def get_service(session: Annotated[Session, Depends(get_session)]) -> TransactionService:
    return TransactionService(session)


Service = Annotated[TransactionService, Depends(get_service)]
