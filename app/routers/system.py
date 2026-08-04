"""Operational endpoints that do not belong to a domain router."""

from fastapi import APIRouter

from app.database import get_connection

router = APIRouter(tags=["system"])


@router.get("/db-test")
def db_test():
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1")
            result = cursor.fetchone()
    return {"result": result[0]}
