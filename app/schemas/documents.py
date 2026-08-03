"""Request schemas for document management endpoints."""

from pydantic import BaseModel

from app.enums import DocumentStatus


class DocumentCreate(BaseModel):
    id: str
    title: str
    status: DocumentStatus


class DocumentUpdate(BaseModel):
    title: str | None = None
    status: DocumentStatus | None = None
    pinned: bool | None = None
