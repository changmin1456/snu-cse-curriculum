"""data 폴더의 JSON을 읽어 과목과 졸업요건을 제공한다."""

import json
import re
from functools import lru_cache
from pathlib import Path


DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "snu-cse" / "2021"

ROMAN_NUMBERS = {"Ⅰ": "1", "Ⅱ": "2", "Ⅲ": "3"}


@lru_cache
def _load(filename: str) -> dict:
    with open(DATA_DIR / filename, encoding="utf-8") as file:
        return json.load(file)


def get_courses() -> list[dict]:
    return _load("courses.json")["courses"]


def get_requirements() -> dict:
    return _load("requirements.json")


def get_prerequisites() -> list[dict]:
    return _load("prerequisites.json")["edges"]


def get_jobs() -> list[dict]:
    return _load("jobs.json")["jobs"]


@lru_cache
def courses_by_code() -> dict[str, dict]:
    return {course["code"]: course for course in get_courses()}


@lru_cache
def courses_by_name() -> dict[str, dict]:
    return {normalize_name(course["name"]): course for course in get_courses()}


def normalize_name(name: str) -> str:
    """띄어쓰기나 로마 숫자 차이가 있어도 같은 과목으로 비교할 수 있게 한다."""

    for roman, number in ROMAN_NUMBERS.items():
        name = name.replace(roman, number)

    return re.sub(r"[\s·\-:()]", "", name).lower()
