import pytest

from app import guard


@pytest.fixture(autouse=True)
def reset_guard():
    guard.request_counts.clear()
    guard.blocked_visitors.clear()
