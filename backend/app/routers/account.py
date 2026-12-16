import httpx
from fastapi import APIRouter, Header, HTTPException, Response

from app import supabase


router = APIRouter(prefix="/api", tags=["계정"])


@router.delete("/account", status_code=204)
async def delete_account(authorization: str = Header(default="")) -> Response:
    """로그인한 본인의 계정과 저장한 기록을 지운다."""

    if not supabase.is_configured():
        raise HTTPException(503, "계정 기능이 연결되지 않았습니다.")

    scheme, _, access_token = authorization.partition(" ")

    if scheme != "Bearer" or not access_token:
        raise HTTPException(403, "로그인이 필요합니다.")

    try:
        user_id = await supabase.find_user_id(access_token)

        if user_id is None:
            raise HTTPException(403, "로그인이 만료되었습니다. 다시 로그인해 주세요.")

        await supabase.delete_user(user_id)
    except httpx.HTTPError as error:
        raise HTTPException(502, "계정을 지우지 못했습니다. 잠시 뒤에 다시 시도해 주세요.") from error

    return Response(status_code=204)
