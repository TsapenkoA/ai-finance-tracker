"""Version mutations and retain bounded creation receipts."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "transactions", sa.Column("version", sa.Integer(), server_default="1", nullable=False)
    )
    op.create_check_constraint("ck_transactions_version", "transactions", "version > 0")
    op.add_column(
        "transaction_creations",
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.add_column(
        "transaction_creations",
        sa.Column("transaction_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.execute(
        "UPDATE transaction_creations SET transaction_id = (response->>'id')::uuid WHERE EXISTS (SELECT 1 FROM transactions WHERE transactions.id = (response->>'id')::uuid)"
    )
    op.create_foreign_key(
        "fk_creations_transaction",
        "transaction_creations",
        "transactions",
        ["transaction_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_transaction_creations_created_at", "transaction_creations", ["created_at"])
    op.drop_column("transaction_creations", "response")


def downgrade():
    op.add_column("transaction_creations", sa.Column("response", postgresql.JSONB(), nullable=True))
    op.execute(
        "UPDATE transaction_creations SET response = jsonb_build_object('id', coalesce(transaction_id, id)::text)"
    )
    op.alter_column("transaction_creations", "response", nullable=False)
    op.drop_index("ix_transaction_creations_created_at", table_name="transaction_creations")
    op.drop_constraint("fk_creations_transaction", "transaction_creations", type_="foreignkey")
    op.drop_column("transaction_creations", "transaction_id")
    op.drop_column("transaction_creations", "created_at")
    op.drop_constraint("ck_transactions_version", "transactions", type_="check")
    op.drop_column("transactions", "version")
