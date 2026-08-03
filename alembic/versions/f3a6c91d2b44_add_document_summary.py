"""add document summary

Revision ID: f3a6c91d2b44
Revises: e8f2a41c7d65
"""

from alembic import op
import sqlalchemy as sa


revision = "f3a6c91d2b44"
down_revision = "e8f2a41c7d65"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("summary", sa.Text(), nullable=True))
    op.execute(
        """
        UPDATE documents AS d
        SET summary = LEFT(
            REGEXP_REPLACE(
                COALESCE((
                    SELECT dp.text
                    FROM document_pages AS dp
                    WHERE dp.document_id = d.id
                    ORDER BY dp.page_number
                    LIMIT 1
                ), ''),
                '\\s+', ' ', 'g'
            ),
            360
        )
        WHERE d.summary IS NULL
        """
    )


def downgrade() -> None:
    op.drop_column("documents", "summary")
