import asyncio
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from app import guard, supabase
from app.main import app


BROWSER = {"User-Agent": "Mozilla/5.0"}


@pytest.fixture
def visitor():
    client = TestClient(app, headers=BROWSER)
    client.post("/api/visit")

    return client


@pytest.fixture
def fake_supabase(monkeypatch):
    """Supabase가 받은 요청을 모으고, 정해 둔 답을 돌려준다."""

    requests = []
    answers = {}

    def handle(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        status_code, body = answers.get(request.url.path, (200, "ok"))

        return httpx.Response(status_code, json=body)

    transport = httpx.MockTransport(handle)
    monkeypatch.setattr(supabase, "client", httpx.AsyncClient(transport=transport))
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")

    return requests, answers


def check(path: str, ip: str = "ip") -> str:
    return asyncio.run(guard.check_request("visitor", ip, path))


@pytest.mark.parametrize("name", ["python-requests/2.32", "curl/8.0", "HeadlessChrome/140", ""])
def test_crawler_is_blocked(name):
    response = TestClient(app).post("/api/visit", headers={"User-Agent": name})

    assert response.status_code == 403


def test_api_needs_signed_visit_cookie(visitor):
    stranger = TestClient(app, headers=BROWSER)

    assert stranger.get("/api/curriculum").status_code == 401
    assert visitor.get("/api/curriculum").status_code == 200

    for cookie in ("1.a.b", "broken"):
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

    assert [check(path) for _ in range(3)] == ["ok", "ok", "limited"]

    now += 60
    assert [check(path) for _ in range(2)] == ["ok", "ok"]

    now += 60
    assert check(path) == "limited"
    assert check(path, ip="other ip") == "ok"


def test_new_cookie_does_not_reset_limit(visitor, monkeypatch):
    monkeypatch.setitem(guard.REQUEST_LIMITS, "/api/curriculum", (1, 10))

    assert visitor.get("/api/curriculum").status_code == 200

    visitor.cookies.clear()
    visitor.post("/api/visit")

    assert visitor.get("/api/curriculum").status_code == 429


def test_trap_blocks_visitor(visitor):
    visitor.get(guard.TRAP_PATH)

    assert visitor.get("/api/curriculum").status_code == 403


def test_api_documents_are_hidden(visitor):
    assert app.openapi_url is None
    assert visitor.get("/api/docs").status_code == 404
    assert visitor.get("/api/openapi.json").status_code == 404


def test_forwarded_ip_is_trusted_only_on_vercel(monkeypatch):
    request = httpx.Request("GET", "http://test", headers={"x-real-ip": "1.2.3.4"})
    request.client = None

    assert guard.get_client_ip(request) == "unknown"

    monkeypatch.setenv("VERCEL", "1")
    assert guard.get_client_ip(request) == "1.2.3.4"


def test_supabase_result_is_used_without_sending_ip(visitor, fake_supabase):
    requests, answers = fake_supabase
    answers["/rest/v1/rpc/check_request"] = (200, "limited")

    assert visitor.get("/api/curriculum").status_code == 429

    body = json.loads(requests[0].content)
    assert body["p_group"] == "/api/curriculum"
    assert len(body["p_ip_hash"]) == 64
    assert "testclient" not in requests[0].content.decode()


def test_memory_is_used_when_supabase_fails(visitor, fake_supabase, monkeypatch):
    _, answers = fake_supabase
    answers["/rest/v1/rpc/check_request"] = (500, {})
    monkeypatch.setitem(guard.REQUEST_LIMITS, "/api/curriculum", (1, 10))

    assert visitor.get("/api/curriculum").status_code == 200
    assert visitor.get("/api/curriculum").status_code == 429


def test_account_is_deleted_only_for_token_owner(visitor, fake_supabase):
    requests, answers = fake_supabase
    answers["/auth/v1/user"] = (200, {"id": "user-1"})

    assert visitor.delete("/api/account").status_code == 403

    response = visitor.delete("/api/account", headers={"Authorization": "Bearer token"})

    assert response.status_code == 204
    assert requests[-1].method == "DELETE"
    assert requests[-1].url.path == "/auth/v1/admin/users/user-1"


def test_account_is_kept_when_token_is_invalid(visitor, fake_supabase):
    requests, answers = fake_supabase
    answers["/auth/v1/user"] = (401, {})

    response = visitor.delete("/api/account", headers={"Authorization": "Bearer wrong"})

    assert response.status_code == 403
    assert all(request.method != "DELETE" for request in requests)


def test_account_needs_supabase(visitor):
    assert visitor.delete("/api/account").status_code == 503
