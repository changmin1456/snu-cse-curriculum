import time

import pytest
from fastapi.testclient import TestClient

from app import guard
from app.main import app


@pytest.fixture
def visitor():
    client = TestClient(app, headers={"User-Agent": "Mozilla/5.0"})
    client.get("/")

    return client


@pytest.mark.parametrize("name", ["python-requests/2.32", "curl/8.0", "HeadlessChrome/140", ""])
def test_crawler_is_blocked(name):
    response = TestClient(app).get("/", headers={"User-Agent": name})

    assert response.status_code == 403


def test_api_needs_signed_visit_cookie(visitor):
    stranger = TestClient(app, headers={"User-Agent": "Mozilla/5.0"})

    assert stranger.get("/api/curriculum").status_code == 401
    assert visitor.get("/api/curriculum").status_code == 200

    for cookie in ("1.a.b", "broken", "한글".encode().hex()):
        stranger.cookies.set(guard.COOKIE_NAME, cookie)
        assert stranger.get("/api/curriculum").status_code == 401


def test_old_cookie_is_rejected(monkeypatch):
    cookie = guard.create_cookie()
    later = time.time() + guard.COOKIE_SECONDS + 1
    monkeypatch.setattr(guard.time, "time", lambda: later)

    assert not guard.is_valid_cookie(cookie)


def test_minute_limit_resets_but_day_limit_remains(monkeypatch):
    now = 1_800_000_000
    path = "/api/recommendations"
    monkeypatch.setattr(guard.time, "time", lambda: now)
    monkeypatch.setitem(guard.REQUEST_LIMITS, path, (2, 5))

    assert [guard.is_over_limit("ip", path) for _ in range(3)] == [False, False, True]

    now += 60
    assert [guard.is_over_limit("ip", path) for _ in range(2)] == [False, False]

    now += 60
    assert guard.is_over_limit("ip", path)
    assert not guard.is_over_limit("other ip", path)


def test_new_cookie_does_not_reset_limit(visitor, monkeypatch):
    monkeypatch.setitem(guard.REQUEST_LIMITS, "/api/curriculum", (1, 10))

    assert visitor.get("/api/curriculum").status_code == 200

    visitor.cookies.clear()
    visitor.get("/")

    assert visitor.get("/api/curriculum").status_code == 429


def test_trap_blocks_visitor(visitor):
    assert guard.TRAP_PATH in visitor.get("/robots.txt").text
    assert guard.TRAP_PATH in visitor.get("/").text

    visitor.get(guard.TRAP_PATH)

    assert visitor.get("/").status_code == 403


def test_api_documents_are_hidden(visitor):
    assert visitor.get("/docs").status_code == 404
    assert visitor.get("/openapi.json").status_code == 404
