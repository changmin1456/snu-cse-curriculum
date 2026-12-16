from app.models.schemas import CourseItem, PlannedSemester, SimulationRequest
from app.services.plan import evaluate_plan
from tests.helpers import complete_courses, major


DATABASE = "M1522.001800"
DATA_STRUCTURE = "M1522.000900"
OPERATING_SYSTEM = "4190.307"
ALGORITHM = "4190.407"


def semester(year: int, number: int, *courses: CourseItem) -> PlannedSemester:
    return PlannedSemester(year=year, semester=number, courses=courses)


def planned(code: str) -> CourseItem:
    return major(code, None)


def find(result, requirement_id):
    return next(item for item in result.requirements if item.id == requirement_id)


def find_messages(result, kind):
    return [issue.message for issue in result.placement_issues if issue.kind == kind]


def courses_without_algorithm() -> list[CourseItem]:
    return [course for course in complete_courses() if course.code != ALGORITHM]


def test_planned_course_completes_plan():
    courses = courses_without_algorithm()
    plan = [semester(4, 1, planned(ALGORITHM))]

    assert not evaluate_plan(SimulationRequest(courses=courses)).is_plan_complete
    assert evaluate_plan(SimulationRequest(courses=courses, plan=plan)).is_plan_complete


def test_enough_credits_without_required_course_is_not_complete():
    other_course = CourseItem(name="자유선택 3", credits=6)
    result = evaluate_plan(
        SimulationRequest(
            courses=courses_without_algorithm(), plan=[semester(4, 1, other_course)]
        )
    )

    assert find(result, "total").is_met
    assert find(result, "major_required").missing == ["알고리즘"]
    assert not result.is_plan_complete


def test_removing_prerequisite_warns_next_course():
    completed = [major(DATA_STRUCTURE)]
    database = semester(4, 1, planned(DATABASE))
    plan = [semester(3, 2, planned(OPERATING_SYSTEM)), database]

    before = evaluate_plan(SimulationRequest(courses=completed, plan=plan))
    after = evaluate_plan(SimulationRequest(courses=completed, plan=[database]))

    assert find_messages(before, "prerequisite") == []
    assert find_messages(after, "prerequisite") == ["먼저 들을 과목: 운영체제"]


def test_prerequisite_in_same_semester_should_move_earlier():
    plan = [semester(3, 2, planned(DATABASE), planned(OPERATING_SYSTEM))]
    result = evaluate_plan(SimulationRequest(courses=[major(DATA_STRUCTURE)], plan=plan))

    assert find_messages(result, "prerequisite") == ["더 앞 학기로 옮길 과목: 운영체제"]


def test_failed_course_does_not_satisfy_prerequisite():
    completed = [major(DATA_STRUCTURE, "F"), major(OPERATING_SYSTEM)]
    plan = [semester(4, 1, planned(DATABASE))]
    result = evaluate_plan(SimulationRequest(courses=completed, plan=plan))

    assert find_messages(result, "prerequisite") == ["먼저 들을 과목: 자료구조"]


def test_plan_checks_credit_limit_and_standard_semester():
    plan = [semester(3, 1, planned(DATABASE), planned(OPERATING_SYSTEM))]
    result = evaluate_plan(SimulationRequest(plan=plan, max_credits_per_semester=5))

    assert any("최대 5학점" in message for message in find_messages(result, "credit_limit"))
    assert any("2학기 과목" in message for message in find_messages(result, "standard_semester"))


def test_plan_marks_unknown_items_as_check():
    plan = [semester(4, 1, planned(ALGORITHM))]
    result = evaluate_plan(SimulationRequest(courses=courses_without_algorithm(), plan=plan))

    for requirement_id in ("total_gpa", "major_gpa", "life_respect", "thesis"):
        assert find(result, requirement_id).status == "check"

    assert result.is_plan_complete
    assert not result.can_graduate


def test_low_gpa_is_not_complete_when_nothing_is_planned():
    courses = complete_courses()

    for course in courses:
        course.grade = "D0"

    assert not evaluate_plan(SimulationRequest(courses=courses)).is_plan_complete


def test_completed_course_in_plan_is_ignored():
    completed = [major(ALGORITHM, "A0")]
    plan = [semester(4, 1, planned(ALGORITHM))]
    result = evaluate_plan(SimulationRequest(courses=completed, plan=plan))

    assert result.total_credits == completed[0].credits
    assert result.total_gpa == 4.0
    assert find(result, "total_gpa").status == "met"
    assert len(find_messages(result, "duplicate")) == 1


def test_plan_does_not_change_completed_courses():
    request = SimulationRequest(
        courses=courses_without_algorithm(), plan=[semester(4, 1, planned(ALGORITHM))]
    )
    before = request.model_copy(deep=True)

    evaluate_plan(request)

    assert request == before


def test_planned_required_course_fills_required_credits():
    """수강 설계의 전공필수 막대는 이 두 값의 차이를 예정 학점으로 그린다."""

    courses = courses_without_algorithm()
    before = evaluate_plan(SimulationRequest(courses=courses))
    after = evaluate_plan(
        SimulationRequest(courses=courses, plan=[semester(4, 1, planned(ALGORITHM))])
    )

    for requirement_id in ("total", "major", "major_required"):
        difference = find(after, requirement_id).current - find(before, requirement_id).current
        assert difference == 3

    assert find(after, "general").current == find(before, "general").current
