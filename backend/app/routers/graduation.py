from fastapi import APIRouter

from app.models.schemas import (
    GraduationRequest,
    GraduationResult,
    SimulationRequest,
    SimulationResult,
)
from app.services import graduation, plan


router = APIRouter(prefix="/api", tags=["졸업요건"])


@router.post("/graduation")
def check_graduation(request: GraduationRequest) -> GraduationResult:
    return graduation.evaluate(request)


@router.post("/simulation")
def simulate_plan(request: SimulationRequest) -> SimulationResult:
    return plan.evaluate_plan(request)
