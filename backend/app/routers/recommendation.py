from fastapi import APIRouter

from app.models.schemas import RecommendationRequest, RecommendationResult
from app.services.recommendation import recommend


router = APIRouter(prefix="/api", tags=["AI 추천"])


@router.post("/recommendations")
def recommend_courses(request: RecommendationRequest) -> RecommendationResult:
    return recommend(request)
