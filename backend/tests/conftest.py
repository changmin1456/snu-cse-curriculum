import pytest

from app import guard


@pytest.fixture(autouse=True)
def reset_guard(monkeypatch):
    """테스트끼리 요청 수를 나누고, 실제 Supabase에는 연결하지 않는다."""

    for name in ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY"):
        monkeypatch.delenv(name, raising=False)

    guard.request_counts.clear()
    guard.blocked_visitors.clear()
