from fastapi import APIRouter, Request, Response

from app.guard import COOKIE_NAME, COOKIE_SECONDS, create_cookie


router = APIRouter(prefix="/api", tags=["방문"])


@router.post("/visit", status_code=204)
def start_visit(request: Request) -> Response:
    """다른 API를 부르기 전에 필요한 방문 쿠키를 준다."""

    response = Response(status_code=204)
    response.set_cookie(
        COOKIE_NAME,
        create_cookie(),
        max_age=COOKIE_SECONDS,
        path="/api",
        httponly=True,
        samesite="strict",
        secure=request.url.hostname not in ("127.0.0.1", "localhost", "testserver"),
    )

    return response
