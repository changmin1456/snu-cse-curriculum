from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.guard import guard_requests
from app.routers import curriculum, graduation, recommendation, transcript


PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"

# API 구조가 그대로 드러나는 문서 페이지는 열지 않는다.
app = FastAPI(
    title="대학생 커리큘럼 관리 서비스",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.middleware("http")(guard_requests)

app.include_router(curriculum.router)
app.include_router(transcript.router)
app.include_router(graduation.router)
app.include_router(recommendation.router)

app.mount("/", StaticFiles(directory=PUBLIC_DIR, html=True), name="public")
