from io import BytesIO

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen import canvas

from app.catalog import get_courses
from app.models.schemas import CourseItem


def major(code: str, grade: str | None = "A0", **options) -> CourseItem:
    course = next(course for course in get_courses() if course["code"] == code)

    return CourseItem(
        code=code,
        name=course["name"],
        credits=course["credits"],
        category="major",
        grade=grade,
        **options,
    )


def general(name: str, credits: float, category: str) -> CourseItem:
    return CourseItem(name=name, credits=credits, category=category, grade="A0")


def complete_courses() -> list[CourseItem]:
    """단일전공 졸업요건을 정확히 채우는 130학점."""

    required = [
        major(course["code"]) for course in get_courses() if course["category"] == "required"
    ]

    electives = [
        "4190.103A", "4190.210", "4190.307", "4190.310", "M1522.001800",
        "M1522.002100", "4190.408", "4190.409", "4190.428",
    ]

    return [
        *required,
        major("400.013"),
        major("M1522.002400", is_foreign_lecture=True),
        major("4190.209"),
        major("M1522.000200"),
        *[major(code) for code in electives],
        general("대학 글쓰기 1", 2, "writing"),
        general("대학 글쓰기 2: 과학기술글쓰기", 2, "writing"),
        general("중급중국어 1", 3, "language"),
        general("중급중국어 2", 3, "language"),
        general("수학 1", 2, "math"),
        general("수학연습 1", 1, "math"),
        general("고급수학 2", 2, "math"),
        general("고급수학연습 2", 1, "math"),
        general("통계학", 3, "math"),
        general("통계학실험", 1, "math"),
        general("공학수학 1", 3, "math"),
        general("공학수학 2", 3, "math"),
        general("물리학과 실험", 12, "science"),
        general("컴퓨터의 개념 및 실습", 3, "computer"),
        general("문학의 이해", 4, "world:언어와 문학"),
        general("예술의 이해", 4, "world:문화와 예술"),
        general("역사의 이해", 4, "world:역사와 철학"),
        CourseItem(name="자유선택 1", credits=3, grade="A0", is_foreign_lecture=True),
        CourseItem(name="자유선택 2", credits=9, grade="A0", is_foreign_lecture=True),
    ]


def create_pdf(lines: list[str]) -> bytes:
    pdfmetrics.registerFont(UnicodeCIDFont("HYSMyeongJo-Medium"))

    buffer = BytesIO()
    page = canvas.Canvas(buffer)
    page.setFont("HYSMyeongJo-Medium", 11)

    for index, line in enumerate(lines):
        page.drawString(50, 800 - index * 20, line)

    page.save()

    return buffer.getvalue()
