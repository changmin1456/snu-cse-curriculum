from app.catalog import courses_by_code, get_courses, get_prerequisites, get_requirements
from app.models.schemas import CourseItem, GraduationRequest
from app.services.graduation import evaluate
from tests.helpers import complete_courses, major


def check(courses, **options):
    return evaluate(
        GraduationRequest(courses=courses, life_respect_done=True, thesis_done=True, **options)
    )


def find(result, requirement_id):
    return next(item for item in result.requirements if item.id == requirement_id)


def test_data_matches_official_rules():
    required = sum(item["credits"] for item in get_courses() if item["category"] == "required")

    assert required + get_requirements()["common_required_credits"] == 30
    assert len(courses_by_code()) == len(get_courses())

    for edge in get_prerequisites():
        assert edge["from"] in courses_by_code()
        assert edge["to"] in courses_by_code()


def test_complete_student_can_graduate():
    result = check(complete_courses())

    unmet = [item.name for item in result.requirements if not item.is_met]

    assert unmet == []
    assert result.can_graduate
    assert result.total_gpa == 4.0


def test_empty_student_cannot_graduate():
    result = check([])

    assert not result.can_graduate
    assert "알고리즘" in find(result, "major_required").missing


def test_failed_course_is_not_earned_but_lowers_gpa():
    result = check([major("4190.101", "A0"), major("4190.407", "F")])

    assert result.major_credits == 3
    assert result.major_gpa == 2.0
    assert "알고리즘" in find(result, "major_required").missing


def test_retaken_course_is_counted_once():
    result = check([major("4190.101", "F"), major("4190.101", "A0")])

    assert result.major_credits == 3
    assert result.major_gpa == 4.0


def test_common_courses_are_limited_to_nine_credits():
    common = [major(code) for code in ("400.013", "400.015", "400.020", "400.022")]
    exceptions = [major("400.021"), major("M2177.004300")]

    assert check(common).major_credits == 9
    assert check(common + exceptions).major_credits == 15
    assert check(common).total_credits == 12


def test_exception_course_does_not_fill_common_requirement():
    assert not find(check([major("400.021")]), "common_required").is_met


def test_only_one_seminar_counts_as_major():
    assert check([major("4190.209"), major("4190.422")]).major_credits == 1


def test_other_department_is_limited_to_twelve_credits():
    course = CourseItem(name="통계학과 전공", credits=15, category="other_major", grade="A0")

    assert check([course]).major_credits == 12


def test_track_changes_required_major_credits():
    assert find(check([], track="single"), "major").required == 63
    assert find(check([], track="double"), "major").required == 45
    assert find(check([], track="minor"), "major").required == 48


def test_foreign_lectures_need_one_major_course():
    courses = [
        CourseItem(name=f"교양 {number}", credits=3, is_foreign_lecture=True)
        for number in range(3)
    ]

    assert not find(check(courses), "foreign_lectures").is_met
    assert find(
        check([*courses, major("4190.101", is_foreign_lecture=True)]), "foreign_lectures"
    ).is_met


def test_status_separates_unmet_and_check():
    result = evaluate(GraduationRequest(courses=[major("4190.101", None)]))

    assert find(result, "total").status == "unmet"
    assert find(result, "total_gpa").status == "check"
    assert find(result, "thesis").status == "check"
    assert find(check([]), "thesis").status == "met"


def test_choice_requirement_lists_options_instead_of_missing_courses():
    seminar = find(check([]), "seminar")

    assert seminar.options == ["컴퓨터공학세미나", "IT-리더십세미나"]
    assert seminar.missing == []
    assert find(check([major("4190.422")]), "seminar").status == "met"
