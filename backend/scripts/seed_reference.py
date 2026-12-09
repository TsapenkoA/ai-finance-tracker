from dataclasses import asdict
from datetime import date as CalendarDate
from decimal import Decimal
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.infrastructure.config import Settings
from app.transactions.domain import TransactionData, TransactionType
from app.transactions.model import Transaction

REFERENCE_ROWS = (
    (
        "september-food",
        "expense",
        "300.00",
        "2026-09-12",
        "September groceries",
        "Food",
    ),
    (
        "september-transport",
        "expense",
        "100.00",
        "2026-09-15",
        "September transport",
        "Transport",
    ),
    (
        "september-housing",
        "expense",
        "800.00",
        "2026-09-01",
        "September rent",
        "Housing",
    ),
    ("october-salary", "income", "3000.00", "2026-10-01", "October salary", "Salary"),
    ("october-food", "expense", "420.00", "2026-10-12", "October groceries", "Food"),
    (
        "october-transport",
        "expense",
        "80.00",
        "2026-10-15",
        "October transport",
        "Transport",
    ),
    ("october-housing", "expense", "800.00", "2026-10-01", "October rent", "Housing"),
    (
        "october-entertainment",
        "expense",
        "50.50",
        "2026-10-20",
        "October entertainment",
        "Entertainment",
    ),
)


def seed_reference(session: Session) -> int:
    rows = []
    for key, type, amount, date, description, category in REFERENCE_ROWS:
        data = TransactionData(
            type=TransactionType(type),
            amount=Decimal(amount),
            date=CalendarDate.fromisoformat(date),
            description=description,
            category=category,
        )
        rows.append(
            {
                "id": uuid5(NAMESPACE_URL, f"ai-finance-tracker/reference/{key}"),
                **asdict(data),
            }
        )
    inserted_ids = session.scalars(
        insert(Transaction)
        .values(rows)
        .on_conflict_do_nothing(index_elements=[Transaction.id])
        .returning(Transaction.id)
    )
    return len(inserted_ids.all())


def main() -> None:
    engine = create_engine(str(Settings().database_url))
    try:
        with Session(engine) as session, session.begin():
            inserted = seed_reference(session)
        print(f"Added {inserted} reference transactions.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
