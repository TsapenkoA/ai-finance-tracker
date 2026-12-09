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

DEMO_ROWS = (
    ("2026-07-01", "income", "3000.00", "July salary", "Salary"),
    ("2026-07-01", "expense", "800.00", "July rent", "Housing"),
    ("2026-07-08", "expense", "132.80", "July groceries", "Food"),
    ("2026-07-15", "expense", "52.30", "July electricity bill", "Utilities"),
    ("2026-07-24", "expense", "40.00", "Doctor appointment", "Health"),
    ("2026-08-01", "income", "3000.00", "August salary", "Salary"),
    ("2026-08-01", "expense", "800.00", "August rent", "Housing"),
    ("2026-08-09", "expense", "145.35", "August groceries", "Food"),
    ("2026-08-16", "expense", "120.00", "Weekend train trip", "Transport"),
    ("2026-08-22", "expense", "65.00", "Summer concert", "Entertainment"),
    ("2026-11-01", "income", "3100.00", "November salary", "Salary"),
    ("2026-11-01", "expense", "850.00", "November rent", "Housing"),
    ("2026-11-03", "expense", "72.60", "Weekly groceries", "Food"),
    ("2026-11-05", "expense", "58.40", "November electricity bill", "Utilities"),
    ("2026-11-06", "expense", "20.00", "Bus pass", "Transport"),
    ("2026-11-08", "expense", "14.75", "Lunch at a cafe", "Food"),
    (
        "2026-11-10",
        "expense",
        "12.99",
        "November streaming subscription",
        "Entertainment",
    ),
    ("2026-11-12", "expense", "18.30", "Pharmacy supplies", "Health"),
    ("2026-11-14", "expense", "49.00", "Online course", "Education"),
    ("2026-11-16", "expense", "61.20", "Weekend groceries", "Food"),
    ("2026-11-18", "expense", "79.90", "New shoes", "Shopping"),
    ("2026-11-20", "income", "275.00", "November freelance payment", "Other income"),
    ("2026-11-22", "expense", "16.80", "Taxi home", "Transport"),
    ("2026-11-25", "expense", "45.00", "November internet bill", "Utilities"),
    ("2026-11-28", "expense", "26.50", "Household supplies", "Other"),
    ("2026-12-01", "income", "3200.00", "December salary", "Salary"),
    ("2026-12-01", "expense", "850.00", "December rent", "Housing"),
    ("2026-12-02", "expense", "78.45", "Weekly groceries", "Food"),
    ("2026-12-03", "expense", "22.00", "Metro pass", "Transport"),
    ("2026-12-04", "expense", "64.80", "December electricity bill", "Utilities"),
    ("2026-12-05", "expense", "16.50", "Lunch with a colleague", "Food"),
    ("2026-12-06", "expense", "24.90", "Pharmacy purchase", "Health"),
    ("2026-12-07", "expense", "28.00", "Movie tickets", "Entertainment"),
    ("2026-12-08", "expense", "35.60", "Programming books", "Education"),
    ("2026-12-09", "expense", "4.80", "Morning coffee", "Food"),
    (
        "2026-12-10",
        "expense",
        "12.99",
        "December streaming subscription",
        "Entertainment",
    ),
    ("2026-12-11", "expense", "18.70", "Taxi to the station", "Transport"),
    ("2026-12-12", "expense", "42.30", "Dinner with friends", "Food"),
    ("2026-12-13", "expense", "89.90", "Winter clothes", "Shopping"),
    ("2026-12-14", "expense", "63.25", "Weekend groceries", "Food"),
    ("2026-12-15", "income", "450.00", "December freelance payment", "Other income"),
    ("2026-12-16", "expense", "45.00", "December internet bill", "Utilities"),
    ("2026-12-18", "expense", "75.00", "Dental checkup", "Health"),
    ("2026-12-19", "expense", "56.80", "Fresh produce and groceries", "Food"),
    ("2026-12-20", "expense", "125.00", "Holiday gifts", "Shopping"),
    ("2026-12-22", "expense", "47.50", "Holiday train tickets", "Transport"),
    ("2026-12-24", "expense", "95.00", "Holiday dinner", "Food"),
    ("2026-12-26", "income", "600.00", "Annual bonus", "Salary"),
    ("2026-12-28", "expense", "30.00", "Charity donation", "Other"),
    ("2026-12-30", "expense", "18.00", "Museum visit", "Entertainment"),
    ("2026-01-01", "income", "2900.00", "January salary", "Salary"),
    ("2026-01-01", "expense", "780.00", "January rent", "Housing"),
    ("2026-01-04", "expense", "180.35", "January grocery shopping", "Food"),
    ("2026-01-06", "expense", "68.20", "January electricity bill", "Utilities"),
    ("2026-01-08", "expense", "28.00", "January transit pass", "Transport"),
    ("2026-01-12", "expense", "22.40", "January pharmacy purchase", "Health"),
    ("2026-01-15", "expense", "39.00", "Python course", "Education"),
    ("2026-01-18", "expense", "24.00", "Cinema night", "Entertainment"),
    ("2026-01-21", "expense", "74.90", "Winter boots", "Shopping"),
    ("2026-01-25", "income", "200.00", "January freelance payment", "Other income"),
    ("2026-02-01", "income", "2900.00", "February salary", "Salary"),
    ("2026-02-01", "expense", "780.00", "February rent", "Housing"),
    ("2026-02-04", "expense", "165.80", "February grocery shopping", "Food"),
    ("2026-02-06", "expense", "62.45", "February electricity bill", "Utilities"),
    ("2026-02-08", "expense", "28.00", "February transit pass", "Transport"),
    ("2026-02-12", "expense", "45.00", "Eye examination", "Health"),
    ("2026-02-15", "expense", "27.50", "Database textbook", "Education"),
    ("2026-02-18", "expense", "32.00", "Bowling with friends", "Entertainment"),
    ("2026-02-21", "expense", "49.99", "Wireless keyboard", "Shopping"),
    ("2026-02-25", "income", "325.00", "February freelance payment", "Other income"),
    ("2026-03-01", "income", "3000.00", "March salary", "Salary"),
    ("2026-03-01", "expense", "800.00", "March rent", "Housing"),
    ("2026-03-04", "expense", "192.60", "March grocery shopping", "Food"),
    ("2026-03-06", "expense", "55.30", "March electricity bill", "Utilities"),
    ("2026-03-08", "expense", "35.50", "March transport tickets", "Transport"),
    ("2026-03-12", "expense", "30.00", "March medical consultation", "Health"),
    ("2026-03-15", "expense", "59.00", "Web development course", "Education"),
    ("2026-03-18", "expense", "45.00", "Theater tickets", "Entertainment"),
    ("2026-03-21", "expense", "89.50", "Spring jacket", "Shopping"),
    ("2026-03-25", "income", "180.00", "March freelance payment", "Other income"),
    ("2026-04-01", "income", "3000.00", "April salary", "Salary"),
    ("2026-04-01", "expense", "800.00", "April rent", "Housing"),
    ("2026-04-04", "expense", "178.25", "April grocery shopping", "Food"),
    ("2026-04-06", "expense", "48.70", "April electricity bill", "Utilities"),
    ("2026-04-08", "expense", "28.00", "April transit pass", "Transport"),
    ("2026-04-12", "expense", "36.80", "April pharmacy purchase", "Health"),
    ("2026-04-15", "expense", "24.90", "Design handbook", "Education"),
    ("2026-04-18", "expense", "38.00", "Art exhibition tickets", "Entertainment"),
    ("2026-04-21", "expense", "65.00", "Running shoes", "Shopping"),
    ("2026-04-25", "income", "400.00", "April freelance payment", "Other income"),
    ("2026-05-01", "income", "3050.00", "May salary", "Salary"),
    ("2026-05-01", "expense", "800.00", "May rent", "Housing"),
    ("2026-05-04", "expense", "204.15", "May grocery shopping", "Food"),
    ("2026-05-06", "expense", "43.60", "May electricity bill", "Utilities"),
    ("2026-05-08", "expense", "42.00", "May train tickets", "Transport"),
    ("2026-05-12", "expense", "55.00", "Routine health checkup", "Health"),
    ("2026-05-15", "expense", "45.00", "Language course", "Education"),
    ("2026-05-18", "expense", "52.00", "Live music tickets", "Entertainment"),
    ("2026-05-21", "expense", "119.00", "New backpack", "Shopping"),
    ("2026-05-25", "income", "250.00", "May freelance payment", "Other income"),
)


def seed_demo(session: Session) -> int:
    rows = []
    for date, type, amount, description, category in DEMO_ROWS:
        data = TransactionData(
            type=TransactionType(type),
            amount=Decimal(amount),
            date=CalendarDate.fromisoformat(date),
            description=description,
            category=category,
        )
        rows.append(
            {
                "id": uuid5(NAMESPACE_URL, f"fintrack/demo-2026/{date}/{type}/{description}"),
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
            inserted = seed_demo(session)
        print(f"Added {inserted} demo transactions.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
