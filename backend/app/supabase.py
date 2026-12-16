"""서버에서만 쓰는 Supabase 호출. 비밀 키는 이 파일 밖으로 내보내지 않는다."""

import os

import httpx


TIMEOUT_SECONDS = 3

client = httpx.AsyncClient(timeout=TIMEOUT_SECONDS)


def is_configured() -> bool:
    return bool(_get_url() and _get_secret_key())


async def call_function(name: str, arguments: dict):
    """supabase/migrations에서 만든 DB 함수를 실행한다."""

    response = await client.post(
        f"{_get_url()}/rest/v1/rpc/{name}",
        headers={"apikey": _get_secret_key()},
        json=arguments,
    )
    response.raise_for_status()

    return response.json() if response.content else None


async def find_user_id(access_token: str) -> str | None:
    """로그인 토큰이 유효하면 사용자 id를, 아니면 None을 돌려준다."""

    response = await client.get(
        f"{_get_url()}/auth/v1/user",
        headers={"apikey": _get_secret_key(), "Authorization": f"Bearer {access_token}"},
    )

    if response.status_code in (401, 403):
        return None

    response.raise_for_status()

    return response.json()["id"]


async def delete_user(user_id: str) -> None:
    """계정을 지운다. 저장한 기록은 외래 키 설정에 따라 함께 지워진다."""

    response = await client.delete(
        f"{_get_url()}/auth/v1/admin/users/{user_id}",
        headers={"apikey": _get_secret_key()},
    )
    response.raise_for_status()


def _get_url() -> str:
    return os.getenv("SUPABASE_URL", "").rstrip("/")


def _get_secret_key() -> str:
    return os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
