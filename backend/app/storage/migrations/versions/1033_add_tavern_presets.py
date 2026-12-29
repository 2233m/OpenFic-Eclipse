# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Store imported SillyTavern presets separately from frequently read settings."""

from alembic import op
import sqlalchemy as sa

revision = "1033"
down_revision = "1032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tavern_presets",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
    )


def downgrade() -> None:
    op.execute("DELETE FROM settings WHERE key = 'active_tavern_preset'")
    op.drop_table("tavern_presets")
