from fastapi import APIRouter, HTTPException, UploadFile

from app.models.schemas import Transcript
from app.services.transcript import TranscriptError, parse_pdf


# Vercel은 4.5MB가 넘는 요청을 받지 않는다.
MAX_FILE_SIZE = 4 * 1024 * 1024

router = APIRouter(prefix="/api", tags=["성적표"])


@router.post("/transcript")
def upload_transcript(file: UploadFile) -> Transcript:
    content = file.file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "파일은 4MB까지만 올릴 수 있습니다.")

    if not content.startswith(b"%PDF-"):
        raise HTTPException(400, "PDF 파일만 올릴 수 있습니다.")

    try:
        return parse_pdf(content)
    except TranscriptError as error:
        raise HTTPException(422, str(error)) from error
