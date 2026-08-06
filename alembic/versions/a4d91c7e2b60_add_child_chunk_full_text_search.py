"""Add full-text search support to child chunks.

Revision ID: a4d91c7e2b60
Revises: fc7b2d31a6e0
Create Date: 2026-08-06
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a4d91c7e2b60"
down_revision: Union[str, Sequence[str], None] = "fc7b2d31a6e0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "document_chunk_children",
        sa.Column(
            "search_vector",
            postgresql.TSVECTOR(),
            sa.Computed(
                "to_tsvector('english', coalesce(text, ''))",
                persisted=True,
            ),
            nullable=True,
        ),
    )
    op.create_index(
        "ix_document_chunk_children_search_vector",
        "document_chunk_children",
        ["search_vector"],
        unique=False,
        postgresql_using="gin",
    )


def downgrade() -> None:
    op.drop_index(
        "ix_document_chunk_children_search_vector",
        table_name="document_chunk_children",
        postgresql_using="gin",
    )
    op.drop_column(
        "document_chunk_children",
        "search_vector",
    )
