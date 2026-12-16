"""크롤링과 과도한 요청을 막는다. 기록은 메모리에만 두어 서버를 다시 켜면 지워진다."""

import hashlib
import hmac
import secrets
import time

from fastapi import Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response


MINUTE = 60
DAY = 24 * 60 * 60

# 주소별 (1분 한도, 하루 한도). 같은 IP를 여러 학생이 쓸 수 있어 계산 API는 넉넉하게 둔다.
REQUEST_LIMITS = {
    "/api/curriculum": (30, 1000),
    "/api/transcript": (10, 200),
    "/api/recommendations": (5, 50),
}
DEFAULT_LIMIT = (300, 20000)

CRAWLER_NAMES = (
    "python-requests", "python-httpx", "python-urllib", "aiohttp", "scrapy",
    "curl", "wget", "go-http-client", "headlesschrome", "phantomjs",
)

# 사람에게는 보이지 않는 링크. robots.txt에서 금지했으므로 정상 검색 로봇도 열지 않는다.
TRAP_PATH = "/course-archive"
TRAP_BLOCK_SECONDS = 10 * MINUTE

COOKIE_NAME = "visit"
COOKIE_SECONDS = 12 * 60 * 60
COOKIE_SECRET = secrets.token_bytes(32)

ROBOTS_TEXT = f"User-agent: *\nDisallow: /api/\nDisallow: {TRAP_PATH}\n"

request_counts: dict[tuple[str, str, int, int], int] = {}
blocked_visitors: dict[tuple[str, str], float] = {}


async def guard_requests(request: Request, call_next) -> Response:
    path = request.url.path
    ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    visitor = (ip, user_agent)

    if path == "/robots.txt":
        return PlainTextResponse(ROBOTS_TEXT)

    if is_crawler(user_agent):
        return _reject(403, "자동 수집 프로그램은 사용할 수 없습니다.")

    if is_blocked(visitor):
        return _reject(403, "자동 수집으로 보여 잠시 차단했습니다. 10분 뒤에 다시 시도해 주세요.")

    if path.rstrip("/") == TRAP_PATH:
        blocked_visitors[visitor] = time.time() + TRAP_BLOCK_SECONDS
        return _reject(403, "사용할 수 없는 주소입니다.")

    if path.startswith("/api/"):
        if not is_valid_cookie(request.cookies.get(COOKIE_NAME, "")):
            return _reject(401, "방문 정보가 만료되었습니다. 페이지를 새로고침해 주세요.")

        if is_over_limit(ip, path):
            return _reject(429, "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.")

    response = await call_next(request)

    if path in ("/", "/index.html"):
        response.set_cookie(
            COOKIE_NAME,
            create_cookie(),
            max_age=COOKIE_SECONDS,
            httponly=True,
            samesite="strict",
            secure=request.url.scheme == "https",
        )

    return response


def is_crawler(user_agent: str) -> bool:
    if not user_agent:
        return True

    return any(name in user_agent.lower() for name in CRAWLER_NAMES)


def is_blocked(visitor: tuple[str, str]) -> bool:
    blocked_until = blocked_visitors.get(visitor)

    if blocked_until is None:
        return False

    if blocked_until <= time.time():
        del blocked_visitors[visitor]
        return False

    return True


def is_over_limit(ip: str, path: str) -> bool:
    """1분과 하루 동안의 요청 수를 IP별로 센다."""

    minute_limit, day_limit = REQUEST_LIMITS.get(path, DEFAULT_LIMIT)

    # 없는 주소를 계속 바꿔 부르는 요청도 하나로 묶어서 센다.
    group = path if path in REQUEST_LIMITS else "other"

    minute_count = _count_request(ip, group, MINUTE)
    day_count = _count_request(ip, group, DAY)

    return minute_count > minute_limit or day_count > day_limit


def create_cookie() -> str:
    visit = f"{int(time.time())}.{secrets.token_hex(8)}"

    return f"{visit}.{_sign(visit)}"


def is_valid_cookie(cookie: str) -> bool:
    visit, _, signature = cookie.rpartition(".")

    if not hmac.compare_digest(signature.encode(), _sign(visit).encode()):
        return False

    created_at = int(visit.split(".")[0])

    return time.time() - created_at < COOKIE_SECONDS


def _count_request(ip: str, group: str, seconds: int) -> int:
    window = int(time.time() // seconds)
    key = (ip, group, seconds, window)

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
    return hmac.new(COOKIE_SECRET, value.encode(), hashlib.sha256).hexdigest()


def _reject(status_code: int, message: str) -> JSONResponse:
    return JSONResponse({"detail": message}, status_code=status_code)
