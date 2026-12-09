from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Numeric, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.base import Base


class TransactionCreation(Base):
    __tablename__ = "transaction_creations"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    transaction_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[UUID] = mapped_column(
        primary_key=True, default=uuid4, server_default=text("gen_random_uuid()")
    )
    type: Mapped[str] = mapped_column(String(7))
    amount: Mapped[Decimal] = mapped_column(Numeric())
    date: Mapped[Date] = mapped_column()
    description: Mapped[str] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(20))
    source: Mapped[str] = mapped_column(String(6), default="manual", server_default="manual")
    version: Mapped[int] = mapped_column(default=1, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        CheckConstraint("version > 0", name="ck_transactions_version"),
        CheckConstraint("type IN ('income', 'expense')", name="ck_transactions_type"),
        CheckConstraint("source IN ('manual', 'ai')", name="ck_transactions_source"),
        CheckConstraint(
            "amount > 0 AND amount <= 999999999999.99",
            name="ck_transactions_amount_range",
        ),
        CheckConstraint("scale(amount) <= 2", name="ck_transactions_amount_scale"),
        CheckConstraint(
            "char_length(description) BETWEEN 1 AND 255 AND description ~ '[^[:space:]]'",
            name="ck_transactions_description",
        ),
        CheckConstraint(
            "(type = 'expense' AND category IN ('Food', 'Transport', 'Housing', 'Utilities', "
            "'Health', 'Entertainment', 'Shopping', 'Education', 'Other')) OR "
            "(type = 'income' AND category IN ('Salary', 'Other income'))",
            name="ck_transactions_category_type",
        ),
        Index("ix_transactions_date_id", date.desc(), id.desc()),
    )
