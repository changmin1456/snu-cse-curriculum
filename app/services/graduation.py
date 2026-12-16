"""21학번 졸업요건 판정."""

from app.catalog import (
    courses_by_code,
    get_courses,
    get_requirements,
    normalize_name,
)
from app.models.schemas import (
    CourseItem,
    GraduationRequest,
    GraduationResult,
    Requirement,
)


GRADE_POINTS = {
    "A+": 4.3, "A0": 4.0, "A-": 3.7,
    "B+": 3.3, "B0": 3.0, "B-": 2.7,
    "C+": 2.3, "C0": 2.0, "C-": 1.7,
    "D+": 1.3, "D0": 1.0, "D-": 0.7,
    "F": 0.0,
}

FAILED_GRADES = {"F", "U", "W", "I"}

# 공대 공통교과목 9학점 제한을 받지 않는 과목 (정보통신융합, 딥러닝의 기초)
COMMON_LIMIT_EXCEPTIONS = {"400.021", "M2177.004300"}


def evaluate(request: GraduationRequest) -> GraduationResult:
    rules = get_requirements()
    warnings: list[str] = []

    courses = _remove_duplicates(request.courses, warnings)
    earned = [course for course in courses if course.grade not in FAILED_GRADES]
    earned_codes = {course.code for course in earned if course.code}

    total_credits = sum(course.credits for course in earned)
    major_credits = _count_major_credits(earned, warnings)

    total_gpa = _calculate_gpa(courses)
    major_gpa = _calculate_gpa(
        [course for course in courses if course.category in ("major", "other_major")]
    )

    requirements = [
        _credit_requirement("total", "전체", "총 이수학점", total_credits, rules["total_credits"]),
        _gpa_requirement("total_gpa", "전체", "전체 평점", total_gpa),
        *_check_major(request.track, earned, earned_codes, major_credits, major_gpa),
        *_check_general(earned),
        *_check_foreign_lectures(earned),
        Requirement(
            id="life_respect",
            group="기타 졸업 요건",
            name="생명존중(자살예방) 교육",
            is_met=request.life_respect_done,
            needs_check=True,
            note="이수증을 학부 행정실에 제출해야 합니다.",
        ),
        Requirement(
            id="thesis",
            group="기타 졸업 요건",
            name="졸업논문",
            is_met=request.thesis_done,
            needs_check=True,
            note="2027학년도 1학기부터 '컴퓨터공학 학사논문연구'(3학점)가 필수로 개설됩니다.",
        ),
    ]

    return GraduationResult(
        can_graduate=all(requirement.is_met for requirement in requirements),
        total_credits=total_credits,
        major_credits=major_credits,
        total_gpa=total_gpa,
        major_gpa=major_gpa,
        requirements=requirements,
        warnings=warnings,
    )


def _remove_duplicates(courses: list[CourseItem], warnings: list[str]) -> list[CourseItem]:
    """재수강한 과목은 나중 기록만 남긴다. 단, 나중에 낙제했으면 앞의 이수 기록을 남긴다."""

    unique: dict[str, CourseItem] = {}

    for course in courses:
        key = course.code or normalize_name(course.name)
        previous = unique.get(key)

        if previous is None:
            unique[key] = course
            continue

        warnings.append(f"두 번 이상 있는 과목은 한 번만 계산했습니다. ({course.name})")

        previous_passed = previous.grade not in FAILED_GRADES
        current_failed = course.grade in FAILED_GRADES

        if not (previous_passed and current_failed):
            unique[key] = course

    return list(unique.values())


def _calculate_gpa(courses: list[CourseItem]) -> float | None:
    graded = [course for course in courses if course.grade in GRADE_POINTS and course.credits]

    if not graded:
        return None

    points = sum(GRADE_POINTS[course.grade] * course.credits for course in graded)
    credits = sum(course.credits for course in graded)

    return round(points / credits, 2)


def _count_major_credits(earned: list[CourseItem], warnings: list[str]) -> float:
    rules = get_requirements()

    seminar_codes = next(
        rule["options"] for rule in rules["internal_required"] if rule["id"] == "seminar"
    )

    regular = 0.0
    common = 0.0
    other_department = 0.0
    seminar_count = 0

    for course in earned:
        if course.category == "other_major":
            other_department += course.credits

        elif course.category != "major":
            continue

        elif course.code in seminar_codes:
            seminar_count += 1

            if seminar_count == 1:
                regular += course.credits
            else:
                warnings.append("세미나는 1과목만 이수하도록 되어 있어 하나만 전공학점에 넣었습니다.")

        elif _has_common_limit(course.code):
            common += course.credits

        else:
            regular += course.credits

    common_limit = rules["common_credit_limit"]
    other_limit = rules["other_department_credit_limit"]

    if common > common_limit:
        warnings.append(f"공대 공통교과목은 {common_limit}학점까지만 전공으로 인정했습니다.")

    if other_department > other_limit:
        warnings.append(f"타 학과 인정 과목은 {other_limit}학점까지만 전공으로 인정했습니다.")

    return regular + min(common, common_limit) + min(other_department, other_limit)


def _has_common_limit(code: str | None) -> bool:
    if not code or code in COMMON_LIMIT_EXCEPTIONS:
        return False

    return code.startswith(("400.", "M2177."))


def _check_major(
    track: str,
    earned: list[CourseItem],
    earned_codes: set[str],
    major_credits: float,
    major_gpa: float | None,
) -> list[Requirement]:
    rules = get_requirements()
    track_rule = next(rule for rule in rules["tracks"] if rule["id"] == track)

    required_courses = [course for course in get_courses() if course["category"] == "required"]
    done_credits = sum(
        course["credits"] for course in required_courses if course["code"] in earned_codes
    )
    missing_courses = [
        course["name"] for course in required_courses if course["code"] not in earned_codes
    ]

    common_codes = {course["code"] for course in get_courses() if course["category"] == "common"}
    common_credits = sum(course.credits for course in earned if course.code in common_codes)
    common_required = rules["common_required_credits"]

    requirements = [
        _credit_requirement(
            "major",
            "전공",
            f"전공학점 ({track_rule['name']})",
            major_credits,
            track_rule["major_credits"],
        ),
        _gpa_requirement("major_gpa", "전공", "전공 평점", major_gpa),
        Requirement(
            id="major_required",
            group="전공",
            name="전공필수",
            is_met=not missing_courses,
            current=done_credits,
            required=sum(course["credits"] for course in required_courses),
            missing=missing_courses,
        ),
        Requirement(
            id="common_required",
            group="전공",
            name="공대 공통교과목",
            is_met=common_credits >= common_required,
            current=min(common_credits, common_required),
            required=common_required,
            options=[
                course["name"] for course in get_courses() if course["category"] == "common"
            ],
            note="전공필수로 인정됩니다.",
        ),
    ]

    catalog = courses_by_code()

    for rule in rules["internal_required"]:
        is_met = any(code in earned_codes for code in rule["options"])
        names = [catalog[code]["name"] for code in rule["options"]]
        has_choice = len(names) > 1

        requirements.append(
            Requirement(
                id=rule["id"],
                group="전공",
                name=rule["name"],
                is_met=is_met,
                current=int(is_met),
                required=1,
                unit="과목",
                options=names if has_choice else [],
                note="학부 내규로 정한 필수 과목입니다.",
            )
        )

    return requirements


def _check_general(earned: list[CourseItem]) -> list[Requirement]:
    rules = get_requirements()["general"]
    area_ids = {area["id"] for area in rules["areas"]}

    total = sum(
        course.credits
        for course in earned
        if course.category in area_ids
        or course.category == "general"
        or course.category.startswith("world:")
    )

    requirements = [
        _credit_requirement("general", "교양", "교양 전체", total, rules["total_credits"])
    ]

    for area in rules["areas"]:
        area_courses = [course for course in earned if course.category == area["id"]]
        names = {normalize_name(course.name) for course in area_courses}
        credits = sum(course.credits for course in area_courses)

        missing = [
            course["name"]
            for course in area["courses"]
            if not any(normalize_name(option) in names for option in course["options"])
        ]

        requirements.append(
            Requirement(
                id=area["id"],
                group="교양",
                name=area["name"],
                is_met=credits >= area["credits"] and not missing,
                current=credits,
                required=area["credits"],
                missing=missing,
                note=area.get("note", ""),
            )
        )

    worlds = rules["worlds"]
    world_courses = [course for course in earned if course.category.startswith("world:")]
    world_credits = sum(course.credits for course in world_courses)
    world_areas = {course.category for course in world_courses}

    requirements.append(
        Requirement(
            id="worlds",
            group="교양",
            name="학문의 세계",
            is_met=(
                world_credits >= worlds["credits"]
                and len(world_areas) >= worlds["minimum_areas"]
            ),
            current=world_credits,
            required=worlds["credits"],
            note=f"{worlds['minimum_areas']}개 영역 이상 필요, 현재 {len(world_areas)}개 영역",
        )
    )

    return requirements


def _check_foreign_lectures(earned: list[CourseItem]) -> list[Requirement]:
    rules = get_requirements()["foreign_lectures"]

    lectures = [course for course in earned if course.is_foreign_lecture]
    major_lectures = [
        course for course in lectures if course.category in ("major", "other_major")
    ]

    return [
        Requirement(
            id="foreign_lectures",
            group="기타 졸업 요건",
            name="외국어진행강좌",
            is_met=len(lectures) >= rules["total"] and len(major_lectures) >= rules["major"],
            current=len(lectures),
            required=rules["total"],
            unit="과목",
            note=f"전공 {rules['major']}과목 이상 포함 (현재 {len(major_lectures)}과목), 대학영어 제외",
        )
    ]


def _credit_requirement(
    id: str, group: str, name: str, current: float, required: float
) -> Requirement:
    return Requirement(
        id=id,
        group=group,
        name=name,
        is_met=current >= required,
        current=current,
        required=required,
    )


def _gpa_requirement(id: str, group: str, name: str, gpa: float | None) -> Requirement:
    minimum = get_requirements()["minimum_gpa"]

    return Requirement(
        id=id,
        group=group,
        name=name,
        is_met=gpa is not None and gpa >= minimum,
        needs_check=gpa is None,
        current=gpa,
        required=minimum,
        unit="점",
    )
