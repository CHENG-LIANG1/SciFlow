"""add document created at

Revision ID: fc7b2d31a6e0
Revises: f8d42b6e190c
"""

from alembic import op
import sqlalchemy as sa


revision = "fc7b2d31a6e0"
down_revision = "f8d42b6e190c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "documents",
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("documents", "created_at")
