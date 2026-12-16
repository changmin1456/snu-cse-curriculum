from fastapi import APIRouter

from app.catalog import get_courses, get_jobs, get_prerequisites, get_requirements


router = APIRouter(prefix="/api", tags=["커리큘럼"])


@router.get("/curriculum")
def read_curriculum() -> dict:
    return {
        "courses": get_courses(),
        "prerequisites": get_prerequisites(),
        "requirements": get_requirements(),
        "jobs": [job["name"] for job in get_jobs()],
    }
