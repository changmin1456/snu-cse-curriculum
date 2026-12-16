from types import SimpleNamespace

import anthropic
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import recommendation
from tests.helpers import create_pdf


client = TestClient(app)
client.get("/")


def fake_claude(monkeypatch, parse):
    fake = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse)))

    monkeypatch.setattr(recommendation.anthropic, "Anthropic", lambda **options: fake)


def test_pages_and_curriculum():
    assert client.get("/").status_code == 200

    curriculum = client.get("/api/curriculum").json()

    assert len(curriculum["courses"]) == 77


def test_upload_transcript():
    pdf = create_pdf(["4190.101 이산수학 3 A0"])
    response = client.post("/api/transcript", files={"file": ("grades.pdf", pdf)})

    assert response.status_code == 200
    assert response.json()["courses"][0]["code"] == "4190.101"


def test_upload_rejects_other_files():
    response = client.post("/api/transcript", files={"file": ("grades.txt", b"hello")})

    assert response.status_code == 400


def test_graduation_and_simulation():
    assert client.post("/api/graduation", json={}).json()["can_graduate"] is False
    assert client.post("/api/simulation", json={}).json()["placement_issues"] == []


def test_ai_recommendation_drops_unknown_and_completed_courses(monkeypatch):
    sent = {}

    def parse(**options):
        sent.update(options)

        answer = recommendation.AiRecommendation(
            summary="데이터 처리 과목부터 들으세요.",
            courses=[
                recommendation.AiCourse(code="M1522.001800", reason="필요합니다."),
                recommendation.AiCourse(code="NOPE", reason="없는 과목"),
                recommendation.AiCourse(code="4190.101", reason="이미 들은 과목"),
            ],
        )

        return SimpleNamespace(stop_reason="end_turn", parsed_output=answer)

    fake_claude(monkeypatch, parse)

    body = {"job": "백엔드 개발자", "completed_codes": ["4190.101"]}
    result = client.post("/api/recommendations", json=body).json()

    assert result["source"] == "ai"
    assert [course["code"] for course in result["courses"]] == ["M1522.001800"]
    assert sent["model"] == "claude-opus-5-5"


@pytest.mark.parametrize("error", [TypeError("no key"), anthropic.AnthropicError("fail")])
def test_recommendation_falls_back(monkeypatch, error):
    def parse(**options):
        raise error

    fake_claude(monkeypatch, parse)

    result = client.post("/api/recommendations", json={"job": "백엔드 개발자"}).json()

    assert result["source"] == "basic"
    assert result["courses"]
