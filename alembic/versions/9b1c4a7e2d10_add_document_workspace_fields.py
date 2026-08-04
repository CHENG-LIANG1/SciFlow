"""增加文档工作台状态、处理结果和置顶字段。

Revision ID: 9b1c4a7e2d10
Revises: 2dfbfe95619f
Create Date: 2026-08-03 17:40:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9b1c4a7e2d10"
down_revision: Union[str, Sequence[str], None] = "2dfbfe95619f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "documents",
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "documents",
        sa.Column("processing_progress", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "documents",
        sa.Column("processing_message", sa.String(length=200), nullable=True),
    )
    op.add_column(
        "documents",
        sa.Column("processing_error", sa.Text(), nullable=True),
    )
    op.add_column(
        "documents",
        sa.Column("page_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "documents",
        sa.Column("chunk_count", sa.Integer(), nullable=False, server_default="0"),
    )

    op.execute(
        """
        UPDATE documents
        SET page_count = (
                SELECT COUNT(*) FROM document_pages
                WHERE document_pages.document_id = documents.id
            ),
            chunk_count = (
                SELECT COUNT(*) FROM document_chunks
                WHERE document_chunks.document_id = documents.id
            ),
            processing_progress = CASE
                WHEN status IN ('completed', 'failed') THEN 100
                WHEN status = 'processing' THEN 10
                ELSE 0
            END,
            processing_message = CASE
                WHEN status = 'completed' THEN '处理完成'
                WHEN status = 'failed' THEN '处理失败'
                WHEN status = 'processing' THEN '正在处理'
                ELSE '尚未开始'
            END
        """
    )

    op.drop_constraint(
        "document_pages_document_id_fkey",
        "document_pages",
        type_="foreignkey",
    )
    op.create_foreign_key(
        "document_pages_document_id_fkey",
        "document_pages",
        "documents",
        ["document_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.drop_constraint(
        "document_chunks_document_id_fkey",
        "document_chunks",
        type_="foreignkey",
    )
    op.create_foreign_key(
        "document_chunks_document_id_fkey",
        "document_chunks",
        "documents",
        ["document_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint(
        "document_chunks_document_id_fkey",
        "document_chunks",
        type_="foreignkey",
    )
    op.create_foreign_key(
        "document_chunks_document_id_fkey",
        "document_chunks",
        "documents",
        ["document_id"],
        ["id"],
    )
    op.drop_constraint(
        "document_pages_document_id_fkey",
        "document_pages",
        type_="foreignkey",
    )
    op.create_foreign_key(
        "document_pages_document_id_fkey",
        "document_pages",
        "documents",
        ["document_id"],
        ["id"],
    )

    op.drop_column("documents", "chunk_count")
    op.drop_column("documents", "page_count")
    op.drop_column("documents", "processing_error")
    op.drop_column("documents", "processing_message")
    op.drop_column("documents", "processing_progress")
    op.drop_column("documents", "pinned")
