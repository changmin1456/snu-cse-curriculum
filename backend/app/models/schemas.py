from typing import Literal

from pydantic import BaseModel, Field, computed_field


Category = Literal[
    "major",
    "other_major",
    "writing",
    "language",
    "math",
    "science",
    "computer",
    "world:언어와 문학",
    "world:문화와 예술",
    "world:역사와 철학",
    "world:정치와 경제",
    "world:인간과 사회",
    "world:생명과 환경",
    "general",
    "free",
]

Track = Literal["single", "double", "minor"]


class CourseItem(BaseModel):
    """이수했거나 이수할 과목 하나."""

    code: str | None = None
    name: str = Field(min_length=1, max_length=100)
    credits: float = Field(ge=0, le=20)
    category: Category = "free"
    grade: str | None = Field(default=None, max_length=3)
    is_foreign_lecture: bool = False
    semester: str | None = None


class Transcript(BaseModel):
    courses: list[CourseItem]
    warnings: list[str]


class GraduationRequest(BaseModel):
    track: Track = "single"
    courses: list[CourseItem] = Field(default_factory=list, max_length=300)
    life_respect_done: bool = False
    thesis_done: bool = False


class Requirement(BaseModel):
    id: str
    group: str
    name: str
    is_met: bool
    needs_check: bool = False
    current: float | None = None
    required: float | None = None
    unit: str = "학점"
    missing: list[str] = Field(default_factory=list)
    options: list[str] = Field(default_factory=list)
    note: str = ""

    @computed_field
    @property
    def status(self) -> Literal["met", "unmet", "check"]:
        """check는 입력한 내용만으로 판단할 수 없어 사용자가 확인할 요건이다."""

        if self.is_met:
            return "met"

        return "check" if self.needs_check else "unmet"


class GraduationResult(BaseModel):
    can_graduate: bool
    total_credits: float
    major_credits: float
    total_gpa: float | None
    major_gpa: float | None
    requirements: list[Requirement]
    warnings: list[str]


class PlannedSemester(BaseModel):
    year: int = Field(ge=1, le=8)
    semester: Literal[1, 2]
    courses: list[CourseItem] = Field(default_factory=list, max_length=30)


class SimulationRequest(GraduationRequest):
    plan: list[PlannedSemester] = Field(default_factory=list, max_length=16)
    max_credits_per_semester: float = Field(default=18, ge=1, le=30)


class PlacementIssue(BaseModel):
    """계획한 학기나 과목에 보여 줄 배치 경고."""

    kind: Literal["prerequisite", "duplicate", "credit_limit", "standard_semester"]
    year: int
    semester: int
    course_name: str | None = None
    message: str


class SimulationResult(GraduationResult):
    is_plan_complete: bool
    placement_issues: list[PlacementIssue]


class RecommendationRequest(BaseModel):
    job: str = Field(min_length=1, max_length=100)
    completed_codes: list[str] = Field(default_factory=list, max_length=300)


class RecommendedCourse(BaseModel):
    code: str
    name: str
    credits: float
    reason: str


class RecommendationResult(BaseModel):
    source: Literal["ai", "basic"]
    message: str
    summary: str
    courses: list[RecommendedCourse]
