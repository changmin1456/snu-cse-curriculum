import pytest

from app.services.transcript import TranscriptError, parse_pdf, parse_text
from tests.helpers import create_pdf


def test_reads_korean_pdf():
    content = create_pdf([
        "2021학년도 1학기",
        "F33.101 대학 글쓰기 1 2 A0",
        "2022학년도 1학기",
        "M1522.000600 컴퓨터프로그래밍 4 A+",
        "M1522.000700 논리설계 4 B-",
    ])

    courses = parse_pdf(content).courses

    assert [course.name for course in courses] == ["대학 글쓰기 1", "컴퓨터프로그래밍", "논리설계"]
    assert [course.credits for course in courses] == [2, 4, 4]
    assert [course.grade for course in courses] == ["A0", "A+", "B-"]
    assert [course.category for course in courses] == ["writing", "major", "major"]
    assert courses[1].semester == "2022-1"


def test_finds_major_code_by_name():
    course = parse_text("창의적통합설계 1 3 A0")[0]

    assert course.code == "M1522.000200"
    assert course.credits == 3


def test_reads_two_columns_in_one_line():
    courses = parse_text("4190.101 이산수학 3 A0    4190.407 알고리즘 3 B+")

    assert [course.code for course in courses] == ["4190.101", "4190.407"]


def test_pass_fail_grade():
    assert parse_text("4190.209 컴퓨터공학세미나 1 S")[0].grade == "S"


def test_summary_lines_are_ignored():
    assert parse_text("총 취득학점 130 평점평균 3.85") == []


@pytest.mark.parametrize("content", [b"%PDF-broken", create_pdf([]), create_pdf(["안내문"])])
def test_bad_pdf_has_friendly_error(content):
    with pytest.raises(TranscriptError):
        parse_pdf(content)
