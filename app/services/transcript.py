"""성적표 PDF에서 과목, 학점, 성적을 읽는다. 파일은 저장하지 않는다."""

import re
from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from app.catalog import courses_by_code, courses_by_name, normalize_name
from app.models.schemas import CourseItem, Transcript


MAX_PAGES = 20

COURSE_PATTERN = re.compile(
    r"(?:(?P<code>[A-Z]?\d{2,4}[A-Z]?\.\d{3,6}[A-Z]?)\s+)?"
    r"(?P<name>[가-힣A-Za-z][^\n]*?)\s+"
    r"(?P<credits>\d{1,2})(?:\.0)?\s+"
    r"(?P<grade>[A-D][+\-0]|[FSUWI])(?![A-Za-z가-힣0-9+\-])"
)

SEMESTER_PATTERN = re.compile(r"(20\d{2})\s*(?:학년도|년도|년|-|\.)?\s*(1|2|여름|겨울|S|W)\s*학기")

# 교양 과목은 이름으로 영역을 추측하고, 화면에서 사용자가 고칠 수 있게 한다.
CATEGORY_KEYWORDS = [
    ("computer", ["컴퓨터의개념", "컴퓨터의기초"]),
    ("writing", ["글쓰기"]),
    ("math", ["수학", "통계학", "미적분"]),
    ("science", ["물리", "화학", "생물학"]),
    ("language", ["영어", "중국어", "일본어", "독일어", "프랑스어", "불어", "스페인어", "러시아어", "한문"]),
]


class TranscriptError(ValueError):
    """사용자에게 그대로 보여 줄 수 있는 성적표 오류."""


def parse_pdf(content: bytes) -> Transcript:
    try:
        reader = PdfReader(BytesIO(content))

        if reader.is_encrypted and not reader.decrypt(""):
            raise TranscriptError("암호가 걸린 PDF입니다. 암호를 풀고 다시 올려 주세요.")

        if len(reader.pages) > MAX_PAGES:
            raise TranscriptError(f"PDF는 {MAX_PAGES}쪽까지만 읽을 수 있습니다.")

        plain_text = "\n".join(page.extract_text() or "" for page in reader.pages)
        layout_text = "\n".join(
            page.extract_text(extraction_mode="layout") or "" for page in reader.pages
        )
    except TranscriptError:
        raise
    except (PyPdfError, ValueError, KeyError, TypeError, AttributeError, IndexError) as error:
        raise TranscriptError("PDF를 읽지 못했습니다. 파일이 손상되지 않았는지 확인해 주세요.") from error

    if not plain_text.strip() and not layout_text.strip():
        raise TranscriptError("글자를 찾지 못했습니다. 스캔한 이미지 PDF는 읽을 수 없습니다.")

    # PDF마다 글자 배치가 달라서 두 방식 중 과목을 더 많이 찾은 쪽을 쓴다.
    courses = max(parse_text(plain_text), parse_text(layout_text), key=len)

    if not courses:
        raise TranscriptError("과목을 찾지 못했습니다. 아래에서 과목을 직접 추가해 주세요.")

    return Transcript(
        courses=courses,
        warnings=["자동으로 읽은 결과입니다. 빠진 과목과 이수 구분을 꼭 확인해 주세요."],
    )


def parse_text(text: str) -> list[CourseItem]:
    courses: list[CourseItem] = []
    semester = None

    for line in text.splitlines():
        semester_match = SEMESTER_PATTERN.search(line)

        if semester_match:
            semester = f"{semester_match[1]}-{semester_match[2]}"

        for match in COURSE_PATTERN.finditer(line):
            courses.append(_create_course(match, semester))

    return courses


def _create_course(match: re.Match, semester: str | None) -> CourseItem:
    code = match["code"]
    name = re.sub(r"\s+", " ", match["name"]).strip()

    known = courses_by_code().get(code) or courses_by_name().get(normalize_name(name))

    return CourseItem(
        code=known["code"] if known else code,
        name=known["name"] if known else name,
        credits=float(match["credits"]),
        category="major" if known else _guess_category(name),
        grade=match["grade"],
        semester=semester,
    )


def _guess_category(name: str) -> str:
    normalized = normalize_name(name)

    for category, keywords in CATEGORY_KEYWORDS:
        if any(keyword in normalized for keyword in keywords):
            return category

    return "free"
