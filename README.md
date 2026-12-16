# 대학생 커리큘럼 관리 서비스

서울대학교 컴퓨터공학부 21학번 기준으로 졸업 요건을 확인하고 남은 학기를 설계하는 웹사이트입니다.

배포 주소: https://snu-cse-curriculum.vercel.app

로그인하지 않아도 모든 기능을 쓸 수 있고, 이때 기록은 브라우저에만 남습니다.
로그인하면 기록을 계정에 저장해 다른 기기에서도 이어서 볼 수 있습니다.

## 구성

| 부분 | 기술 | 하는 일 |
| --- | --- | --- |
| `frontend` | React, Vite | 화면, 로그인, 기록 저장 |
| `backend` | FastAPI | 성적표 읽기, 졸업 판정, 계획 검사, 과목 추천, 요청 제한 |
| `supabase` | Postgres, Auth | 계정, 학생별 기록, 요청 수 |

세 부분은 Vercel 프로젝트 하나로 배포합니다. `/api`로 시작하는 주소는 FastAPI가, 나머지는 React가 처리합니다.

## 실행

Node.js, Python 3.12 이상, [uv](https://docs.astral.sh/uv/)가 필요합니다.

```bash
uv venv .venv
uv pip install -r backend/requirements-dev.txt
npm --prefix frontend install
cp .env.example .env.local
```

`.env.local`은 비워 두어도 됩니다. 그러면 로그인 버튼이 사라지고 기록은 브라우저에만 저장됩니다.

터미널을 두 개 열어 서버와 화면을 따로 켭니다.

```bash
cd backend && ../.venv/bin/uvicorn app.main:app --reload --env-file ../.env.local
```

```bash
npm --prefix frontend run dev
```

브라우저에서 http://localhost:5173 을 엽니다.

## 환경 변수

| 이름 | 쓰는 곳 | 설명 |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | 브라우저 | 로그인과 기록 저장. 공개되어도 되는 값 |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | 서버 | 요청 수 기록과 계정 삭제. 공개하면 안 되는 값 |
| `VISIT_SECRET` | 서버 | 방문 쿠키 서명. Vercel에서는 꼭 필요 |
| `ANTHROPIC_API_KEY` | 서버 | AI 추천. 없으면 직무별 기본 추천을 보여 주고, 있으면 추천할 때마다 요금이 나옴 |

## 데이터베이스

`supabase/migrations`에 테이블과 권한이 있습니다.

```bash
npx supabase link
npx supabase db push
```

`student_records`는 한 사람에 한 줄이고, 본인만 읽고 쓸 수 있도록 RLS를 켰습니다.
실제 이수 과목(`completed`)과 예정 과목(`plan`)은 다른 칸에 저장합니다.

## 테스트

```bash
cd backend && ../.venv/bin/python -m pytest
```

```bash
npm --prefix frontend test
```

## 폴더

- `backend/app/routers`: API 주소
- `backend/app/services`: 성적표 읽기, 졸업 판정, 수강 계획 검사, 과목 추천
- `backend/app/models`: 요청과 응답 형식
- `backend/data/snu-cse/2021`: 과목, 졸업요건, 선수 관계, 직무별 기본 추천
- `frontend/src/components`: 화면
- `frontend/src/hooks`: 서버 요청과 로그인
- `frontend/src/lib`: 화면과 무관한 계산과 저장
- `docs/graduation-mission.md`: 졸업 미션 설계와 시연 순서

학교 원본 PDF는 저작권이 학교에 있어 저장소에 넣지 않았습니다. 출처 링크는 졸업 요건 화면에 있습니다.

## 크롤링 방지

`backend/app/guard.py`에서 모든 API 요청을 검사합니다.

| 기능 | 막는 것 |
| --- | --- |
| User-Agent 검사 | requests, curl, Scrapy, 창 없는 Chrome처럼 스스로 이름을 밝히는 도구 |
| 서명한 방문 쿠키 | 페이지를 열지 않고 API만 부르는 요청 |
| 1분, 하루 누적 한도 | 같은 IP의 반복 요청. AI 추천은 1분 5회, 하루 50회 |
| 허니팟 | 숨긴 링크까지 따라가는 크롤러. 10분 동안 차단 |

- User-Agent를 바꾸고 쿠키까지 받는 크롤러나 실제 브라우저를 조작하는 도구는 한도 안에서 수집할 수 있습니다.
- 화면 파일은 CDN이 바로 보내므로 검사하지 않습니다. 과목 데이터가 있는 API만 막습니다.
- 과목 데이터는 요청 한 번에 모두 내려가므로 한도로 숨길 수 없습니다.
- Vercel은 서버를 여러 개 켜므로 요청 수를 Supabase에서 함께 셉니다. IP는 원래 값 대신 되돌릴 수 없는 해시로 저장합니다.
- Supabase가 응답하지 않으면 서버 메모리에서 세고 서비스는 계속 동작합니다.

## 알아둘 점

- 실제 서울대 성적표 PDF로는 아직 시험하지 못했습니다. 읽은 결과를 화면에서 확인하고 고쳐야 합니다.
- 성적표는 4MB까지 올릴 수 있습니다. 스캔한 이미지 PDF는 읽을 수 없습니다.
- 선수 관계 중 점선은 공식 자료가 아닌 권장 순서입니다.
- 학기당 최대 18학점은 화면에서 바꿀 수 있는 기본값입니다.
- 시간표 자동 생성과 친구 공유는 아직 없습니다.
