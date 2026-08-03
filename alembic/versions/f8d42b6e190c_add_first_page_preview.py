"""add first page preview

Revision ID: f8d42b6e190c
Revises: f3a6c91d2b44
"""

from alembic import op
import sqlalchemy as sa


revision = "f8d42b6e190c"
down_revision = "f3a6c91d2b44"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("first_page_preview", sa.Text(), nullable=True))
    op.execute(
        """
        UPDATE documents AS d
        SET first_page_preview = LEFT(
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
            700
        )
        WHERE d.first_page_preview IS NULL
        """
    )


def downgrade() -> None:
    op.drop_column("documents", "first_page_preview")
