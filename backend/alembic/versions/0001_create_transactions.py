from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "transactions",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("type", sa.String(7), nullable=False),
        sa.Column("amount", sa.Numeric(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("category", sa.String(20), nullable=False),
        sa.Column("source", sa.String(6), server_default="manual", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "type IN ('income', 'expense')", name="ck_transactions_type"
        ),
        sa.CheckConstraint("source IN ('manual', 'ai')", name="ck_transactions_source"),
        sa.CheckConstraint(
            "amount > 0 AND amount <= 999999999999.99",
            name="ck_transactions_amount_range",
        ),
        sa.CheckConstraint("scale(amount) <= 2", name="ck_transactions_amount_scale"),
        sa.CheckConstraint(
            "char_length(description) BETWEEN 1 AND 255 AND description ~ '[^[:space:]]'",
            name="ck_transactions_description",
        ),
        sa.CheckConstraint(
            "(type = 'expense' AND category IN ('Food', 'Transport', 'Housing', 'Utilities', "
            "'Health', 'Entertainment', 'Shopping', 'Education', 'Other')) OR "
            "(type = 'income' AND category IN ('Salary', 'Other income'))",
            name="ck_transactions_category_type",
        ),
    )
    op.create_index(
        "ix_transactions_date_id",
        "transactions",
        [sa.text("date DESC"), sa.text("id DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_transactions_date_id", table_name="transactions")
    op.drop_table("transactions")
