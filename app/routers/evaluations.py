import json

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.evaluation_service import (
    analyze_report,
    list_reports,
    load_builtin_cases,
    load_report,
    run_evaluation,
)
from app.models import Document
from app.schemas.evaluations import (
    EvaluationAnalysisRequest,
    EvaluationRunRequest,
)


router = APIRouter(prefix="/evaluations", tags=["evaluations"])


def get_model_api_key(
    x_model_api_key: str | None = Header(
        default=None,
        alias="X-Model-API-Key",
    ),
) -> str:
    api_key = (x_model_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="请先配置模型 API Key。",
        )
    return api_key


@router.get("/cases/default")
def get_default_evaluation_cases() -> dict:
    cases = load_builtin_cases()
    return {
        "source": "evals/rag_cases.json",
        "cases": cases,
    }


@router.get("/reports")
def get_evaluation_reports() -> list[dict]:
    return list_reports()


@router.get("/reports/{filename}")
def get_evaluation_report(filename: str) -> dict:
    try:
        return load_report(filename)
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail="Report not found") from error
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@router.post("/run")
async def run_debug_evaluation(
    request: EvaluationRunRequest,
    db: Session = Depends(get_db),
    api_key: str = Depends(get_model_api_key),
) -> dict:
    document = db.get(Document, request.document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if document.status != "completed":
        raise HTTPException(status_code=409, detail="Document is not ready")

    return await run_evaluation(
        db=db,
        document_id=request.document_id,
        cases=[case.model_dump() for case in request.cases],
        pipeline=request.pipeline,
        retrieval_limit=request.retrieval_limit,
        api_key=api_key,
        provider_protocol=request.provider_protocol,
        provider_base_url=request.provider_base_url,
        model_name=request.model_name,
    )


@router.post("/analyze")
async def analyze_debug_evaluation(
    request: EvaluationAnalysisRequest,
    api_key: str = Depends(get_model_api_key),
) -> dict[str, str]:
    if len(json.dumps(request.report, ensure_ascii=False)) > 2_000_000:
        raise HTTPException(status_code=413, detail="Evaluation report is too large")
    analysis = await analyze_report(
        report=request.report,
        api_key=api_key,
        provider_protocol=request.provider_protocol,
        provider_base_url=request.provider_base_url,
        model_name=request.model_name,
    )
    return {"analysis": analysis}
