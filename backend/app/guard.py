"""크롤링과 과도한 요청을 막는다.

Vercel에서는 서버가 여러 개로 늘어나므로 요청 수와 차단 기록을 Supabase에 둔다.
Supabase를 연결하지 않았거나 응답하지 않으면 서버 메모리에서 센다.
"""

import hashlib
import hmac
import logging
import os
import secrets
import time

import httpx
from fastapi import Request
from fastapi.responses import JSONResponse, Response

from app import supabase


logger = logging.getLogger(__name__)

MINUTE = 60
DAY = 24 * 60 * 60

# 주소별 (1분 한도, 하루 한도). 같은 IP를 여러 학생이 쓸 수 있어 계산 API는 넉넉하게 둔다.
REQUEST_LIMITS = {
    "/api/visit": (30, 1000),
    "/api/curriculum": (30, 1000),
    "/api/transcript": (10, 200),
    "/api/recommendations": (5, 50),
    "/api/account": (5, 50),
}
DEFAULT_LIMIT = (300, 20000)

CRAWLER_NAMES = (
    "python-requests", "python-httpx", "python-urllib", "aiohttp", "scrapy",
    "curl", "wget", "go-http-client", "headlesschrome", "phantomjs",
)

# 사람에게는 보이지 않는 링크. robots.txt에서 금지했으므로 정상 검색 로봇도 열지 않는다.
TRAP_PATH = "/course-archive"
TRAP_BLOCK_SECONDS = 10 * MINUTE

VISIT_PATH = "/api/visit"
COOKIE_NAME = "visit"
COOKIE_SECONDS = 12 * 60 * 60

request_counts: dict[tuple[str, str, int, int], int] = {}
blocked_visitors: dict[str, float] = {}


def _read_secret() -> bytes:
    secret = os.getenv("VISIT_SECRET", "")

    if secret:
        return secret.encode()

    # 서버마다 값이 다르면 쿠키가 통하지 않으므로 배포 환경에서는 꼭 필요하다.
    if os.getenv("VERCEL"):
        raise RuntimeError("VISIT_SECRET 환경 변수를 설정해 주세요.")

    return secrets.token_bytes(32)


VISIT_SECRET = _read_secret()


async def guard_requests(request: Request, call_next) -> Response:
    path = request.url.path.rstrip("/")
    user_agent = request.headers.get("user-agent", "")
    ip = get_client_ip(request)

    # IP를 그대로 저장하지 않도록 되돌릴 수 없는 값으로 바꾼다.
    ip_hash = _sign(ip)
    visitor_hash = _sign(f"{ip} {user_agent}")

    if is_crawler(user_agent):
        return _reject(403, "자동 수집 프로그램은 사용할 수 없습니다.")

    if path == TRAP_PATH:
        await block_visitor(visitor_hash)
        return _reject(403, "사용할 수 없는 주소입니다.")

    if path != VISIT_PATH and not is_valid_cookie(request.cookies.get(COOKIE_NAME, "")):
        return _reject(401, "방문 정보가 만료되었습니다. 페이지를 새로고침해 주세요.")

    result = await check_request(visitor_hash, ip_hash, path)

    if result == "blocked":
        return _reject(403, "자동 수집으로 보여 잠시 차단했습니다. 10분 뒤에 다시 시도해 주세요.")

    if result == "limited":
        return _reject(429, "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.")

    return await call_next(request)


def get_client_ip(request: Request) -> str:
    # Vercel이 직접 채우는 값이라 방문자가 바꿀 수 없다. 다른 환경에서는 믿지 않는다.
    if os.getenv("VERCEL"):
        return request.headers.get("x-real-ip", "unknown")

    return request.client.host if request.client else "unknown"


def is_crawler(user_agent: str) -> bool:
    if not user_agent:
        return True

    return any(name in user_agent.lower() for name in CRAWLER_NAMES)


async def check_request(visitor_hash: str, ip_hash: str, path: str) -> str:
    """요청을 한 번 세고 "ok", "blocked", "limited" 중 하나를 돌려준다."""

    minute_limit, day_limit = REQUEST_LIMITS.get(path, DEFAULT_LIMIT)

    # 없는 주소를 계속 바꿔 부르는 요청도 하나로 묶어서 센다.
    group = path if path in REQUEST_LIMITS else "other"

    if supabase.is_configured():
        try:
            return await supabase.call_function(
                "check_request",
                {
                    "p_visitor_hash": visitor_hash,
                    "p_ip_hash": ip_hash,
                    "p_group": group,
                    "p_minute_limit": minute_limit,
                    "p_day_limit": day_limit,
                },
            )
        except httpx.HTTPError as error:
            logger.warning("요청 수를 Supabase에 기록하지 못했습니다: %s", type(error).__name__)

    if is_blocked(visitor_hash):
        return "blocked"

    minute_count = _count_request(ip_hash, group, MINUTE)
    day_count = _count_request(ip_hash, group, DAY)

    if minute_count > minute_limit or day_count > day_limit:
        return "limited"

    return "ok"


async def block_visitor(visitor_hash: str) -> None:
    blocked_visitors[visitor_hash] = time.time() + TRAP_BLOCK_SECONDS

    if supabase.is_configured():
        try:
            await supabase.call_function(
                "block_visitor",
                {"p_visitor_hash": visitor_hash, "p_seconds": TRAP_BLOCK_SECONDS},
            )
        except httpx.HTTPError as error:
            logger.warning("차단을 Supabase에 기록하지 못했습니다: %s", type(error).__name__)


def is_blocked(visitor_hash: str) -> bool:
    blocked_until = blocked_visitors.get(visitor_hash)

    if blocked_until is None:
        return False

    if blocked_until <= time.time():
        del blocked_visitors[visitor_hash]
        return False

    return True


def create_cookie() -> str:
    visit = f"{int(time.time())}.{secrets.token_hex(8)}"

    return f"{visit}.{_sign(visit)}"


def is_valid_cookie(cookie: str) -> bool:
    visit, _, signature = cookie.rpartition(".")

    if not hmac.compare_digest(signature.encode(), _sign(visit).encode()):
        return False

    created_at = int(visit.split(".")[0])

    return time.time() - created_at < COOKIE_SECONDS


def _count_request(ip_hash: str, group: str, seconds: int) -> int:
    window = int(time.time() // seconds)
    key = (ip_hash, group, seconds, window)

    if key not in request_counts:
        _remove_old_counts()

    request_counts[key] = request_counts.get(key, 0) + 1

    return request_counts[key]


def _remove_old_counts() -> None:
    now = time.time()

    for key in list(request_counts):
        seconds, window = key[2], key[3]

        if window < int(now // seconds):
            del request_counts[key]


def _sign(value: str) -> str:
    return hmac.new(VISIT_SECRET, value.encode(), hashlib.sha256).hexdigest()


def _reject(status_code: int, message: str) -> JSONResponse:
    return JSONResponse({"detail": message}, status_code=status_code)
