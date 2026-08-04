from typing import Literal

from pydantic import BaseModel, Field, field_validator


class AskRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="用户针对当前文档提出的问题",
    )
    persona: str | None = Field(
        default=None,
        max_length=1200,
        description="回答风格与科研角色设定，不改变证据约束",
    )
    provider_protocol: Literal["openai", "anthropic"] = Field(
        default="openai",
        description="模型接口协议：OpenAI 兼容或 Anthropic Messages",
    )
    provider_base_url: str = Field(
        default="https://api.moonshot.cn/v1",
        min_length=8,
        max_length=500,
        description="模型供应商 API Base URL",
    )
    model_name: str = Field(
        default="kimi-k3",
        min_length=1,
        max_length=200,
        description="供应商接受的模型名称",
    )

    @field_validator("provider_base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        from app.llm_service import validate_provider_base_url

        return validate_provider_base_url(value)

    @field_validator("model_name")
    @classmethod
    def normalize_model_name(cls, value: str) -> str:
        return value.strip()


class MultiAskRequest(AskRequest):
    document_ids: list[str] = Field(
        ...,
        min_length=1,
        max_length=10,
        description="参与联合问答的文档 ID，最多 10 篇",
    )


class RagSource(BaseModel):
    page_number: int
    chunk_index: int
    child_index: int | None = None
    document_id: str | None = None
    document_title: str | None = None


class AskResponse(BaseModel):
    question: str
    answer: str
    sources: list[RagSource]


class CitationParaphraseRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=5000)
    document_title: str | None = Field(default=None, max_length=500)
    page_number: int = Field(..., ge=1)
    citation_format: Literal["apa7", "harvard", "mla9", "chicago", "ieee", "vancouver"] = "apa7"
    provider_protocol: Literal["openai", "anthropic"] = "openai"
    provider_base_url: str = Field(..., min_length=8, max_length=500)
    model_name: str = Field(..., min_length=1, max_length=200)

    @field_validator("provider_base_url")
    @classmethod
    def validate_citation_base_url(cls, value: str) -> str:
        from app.llm_service import validate_provider_base_url

        return validate_provider_base_url(value)


class CitationParaphraseResponse(BaseModel):
    paraphrase: str
