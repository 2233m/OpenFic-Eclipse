# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Keep imported books and their entry activation rules."""

import sqlalchemy as sa
from alembic import op

revision = "1034"
down_revision = "1033"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "world_books",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column(
            "world_info_id",
            sa.String(),
            sa.ForeignKey("world_info.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_world_books_world_info_id", "world_books", ["world_info_id"])
    for table in ("world_info_entries", "revision_world_entry_snapshots"):
        op.add_column(table, sa.Column("book_id", sa.String(), nullable=True))
        op.add_column(table, sa.Column("activation", sa.JSON(), nullable=True))


def downgrade() -> None:
    for table in ("world_info_entries", "revision_world_entry_snapshots"):
        op.drop_column(table, "activation")
        op.drop_column(table, "book_id")
    op.drop_table("world_books")
