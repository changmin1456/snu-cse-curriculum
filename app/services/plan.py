"""수강 계획의 배치 조건을 검사하고, 계획을 반영한 졸업요건을 계산한다."""

from app.catalog import courses_by_code, get_prerequisites, normalize_name
from app.models.schemas import (
    CourseItem,
    GraduationRequest,
    PlacementIssue,
    PlannedSemester,
    Requirement,
    SimulationRequest,
    SimulationResult,
)
from app.services.graduation import FAILED_GRADES, evaluate


MAJOR_CATEGORIES = ("major", "other_major")


def evaluate_plan(request: SimulationRequest) -> SimulationResult:
    """이수 과목에 예정 과목을 더해 졸업요건을 계산한다. 예정 과목은 통과한다고 가정한다."""

    completed_keys = _get_passed_keys(request.courses)

    # 이미 이수한 과목을 다시 더하면 실제 성적이 사라지므로 뺀다.
    planned = [
        course
        for semester in request.plan
        for course in semester.courses
        if _get_key(course) not in completed_keys
    ]

    result = evaluate(
        GraduationRequest(
            track=request.track,
            courses=[*request.courses, *planned],
            life_respect_done=request.life_respect_done,
            thesis_done=request.thesis_done,
        )
    )

    requirements = [_mark_unknown_gpa(item, planned) for item in result.requirements]
    verifiable = [item for item in requirements if not item.needs_check]

    return SimulationResult(
        can_graduate=all(item.is_met for item in requirements),
        is_plan_complete=all(item.is_met for item in verifiable),
        total_credits=result.total_credits,
        major_credits=result.major_credits,
        total_gpa=result.total_gpa,
        major_gpa=result.major_gpa,
        requirements=requirements,
        warnings=result.warnings,
        placement_issues=check_placements(
            request.courses, request.plan, request.max_credits_per_semester
        ),
    )


def check_placements(
    completed: list[CourseItem],
    plan: list[PlannedSemester],
    max_credits: float,
) -> list[PlacementIssue]:
    """학기 순서대로 학점, 중복, 선수과목, 표준 학기를 검사한다."""

    issues: list[PlacementIssue] = []
    done = _get_passed_keys(completed)
    planned = {_get_key(course) for semester in plan for course in semester.courses}

    for semester in sorted(plan, key=lambda item: (item.year, item.semester)):
        credits = sum(course.credits for course in semester.courses)

        if credits > max_credits:
            issues.append(
                PlacementIssue(
                    kind="credit_limit",
                    year=semester.year,
                    semester=semester.semester,
                    message=f"{credits:g}학점으로 최대 {max_credits:g}학점을 넘습니다.",
                )
            )

        for course in semester.courses:
            issues.extend(_check_course(course, semester, done, planned))

        # 같은 학기에 듣는 과목은 선수과목으로 치지 않으므로 학기가 끝난 뒤에 더한다.
        done.update(_get_key(course) for course in semester.courses)

    return issues


def _check_course(
    course: CourseItem,
    semester: PlannedSemester,
    done: set[str],
    planned: set[str],
) -> list[PlacementIssue]:
    position = {
        "year": semester.year,
        "semester": semester.semester,
        "course_name": course.name,
    }

    if _get_key(course) in done:
        return [
            PlacementIssue(
                kind="duplicate",
                message="이미 이수했거나 앞 학기에 배치한 과목입니다.",
                **position,
            )
        ]

    catalog = courses_by_code()

    if course.code not in catalog:
        return []

    issues: list[PlacementIssue] = []
    missing = [code for code in _get_prerequisite_codes(course.code) if code not in done]
    not_planned = [catalog[code]["name"] for code in missing if code not in planned]
    placed_late = [catalog[code]["name"] for code in missing if code in planned]

    if not_planned:
        issues.append(
            PlacementIssue(
                kind="prerequisite",
                message=f"먼저 들을 과목: {', '.join(not_planned)}",
                **position,
            )
        )

    if placed_late:
        issues.append(
            PlacementIssue(
                kind="prerequisite",
                message=f"더 앞 학기로 옮길 과목: {', '.join(placed_late)}",
                **position,
            )
        )

    standard_semester = catalog[course.code]["semester"]

    if standard_semester and standard_semester != semester.semester:
        issues.append(
            PlacementIssue(
                kind="standard_semester",
                message=f"표준 이수형태에서는 {standard_semester}학기 과목입니다.",
                **position,
            )
        )

    return issues


def _mark_unknown_gpa(item: Requirement, planned: list[CourseItem]) -> Requirement:
    """예정 과목의 성적은 알 수 없으므로 최종 평점을 확인 필요로 바꾼다."""

    if item.id == "total_gpa":
        changes_gpa = len(planned) > 0
    elif item.id == "major_gpa":
        changes_gpa = any(course.category in MAJOR_CATEGORIES for course in planned)
    else:
        return item

    if not changes_gpa:
        return item

    return item.model_copy(
        update={
            "is_met": False,
            "needs_check": True,
            "note": "예정 과목의 성적에 따라 달라집니다.",
        }
    )


def _get_prerequisite_codes(code: str) -> list[str]:
    return [
        edge["from"]
        for edge in get_prerequisites()
        if edge["type"] == "official" and edge["to"] == code
    ]


def _get_passed_keys(courses: list[CourseItem]) -> set[str]:
    return {_get_key(course) for course in courses if course.grade not in FAILED_GRADES}


def _get_key(course: CourseItem) -> str:
    return course.code or normalize_name(course.name)
