"""修正历史文档中永久停留在 pending 的状态。

Revision ID: c4e8d72a1f03
Revises: 9b1c4a7e2d10
Create Date: 2026-08-03 18:00:00
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c4e8d72a1f03"
down_revision: Union[str, Sequence[str], None] = "9b1c4a7e2d10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE documents AS document
        SET status = 'completed',
            processing_progress = 100,
            processing_message = '历史索引已就绪',
            processing_error = NULL
        WHERE document.status = 'pending'
          AND EXISTS (
              SELECT 1
              FROM document_chunks AS chunk
              JOIN document_chunk_children AS child
                ON child.parent_chunk_id = chunk.id
              WHERE chunk.document_id = document.id
          )
        """
    )

    op.execute(
        """
        UPDATE documents
        SET status = 'failed',
            processing_progress = 100,
            processing_message = '历史处理已中断',
            processing_error = '该文档的旧处理任务未完成，请删除后重新上传。'
        WHERE status = 'pending'
        """
    )


def downgrade() -> None:
    # 历史状态无法无损恢复；保留已校正的真实状态。
    pass
