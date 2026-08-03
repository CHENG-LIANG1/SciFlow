"""增加 PDF 内容哈希并回填现有上传文件。

Revision ID: e8f2a41c7d65
Revises: c4e8d72a1f03
Create Date: 2026-08-03 19:00:00
"""

from hashlib import sha256
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8f2a41c7d65"
down_revision: Union[str, Sequence[str], None] = "c4e8d72a1f03"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def file_sha256(path: Path) -> str:
    digest = sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def upgrade() -> None:
    op.add_column(
        "documents",
        sa.Column("content_hash", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "ix_documents_content_hash",
        "documents",
        ["content_hash"],
        unique=False,
    )

    connection = op.get_bind()
    rows = connection.execute(
        sa.text("SELECT id, file_path FROM documents WHERE file_path IS NOT NULL")
    ).mappings()

    for row in rows:
        file_path = Path(row["file_path"])
        if not file_path.is_file():
            continue
        connection.execute(
            sa.text("UPDATE documents SET content_hash = :content_hash WHERE id = :id"),
            {"content_hash": file_sha256(file_path), "id": row["id"]},
        )


def downgrade() -> None:
    op.drop_index("ix_documents_content_hash", table_name="documents")
    op.drop_column("documents", "content_hash")
