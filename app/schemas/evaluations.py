from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EvaluationCase(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str = Field(..., min_length=1, max_length=120)
    question: str = Field(..., min_length=1, max_length=2000)


class EvaluationRunRequest(BaseModel):
    document_id: str = Field(..., min_length=1, max_length=36)
    cases: list[EvaluationCase] = Field(..., min_length=1, max_length=200)
    pipeline: Literal["baseline", "advanced"] = "advanced"
    retrieval_limit: int = Field(default=5, ge=1, le=20)
    provider_protocol: Literal["openai", "anthropic"] = "openai"
    provider_base_url: str = Field(..., min_length=8, max_length=500)
    model_name: str = Field(..., min_length=1, max_length=200)

    @field_validator("provider_base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        from app.llm_service import validate_provider_base_url

        return validate_provider_base_url(value)


class EvaluationAnalysisRequest(BaseModel):
    report: dict[str, Any]
    provider_protocol: Literal["openai", "anthropic"] = "openai"
    provider_base_url: str = Field(..., min_length=8, max_length=500)
    model_name: str = Field(..., min_length=1, max_length=200)

    @field_validator("provider_base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        from app.llm_service import validate_provider_base_url

        return validate_provider_base_url(value)
