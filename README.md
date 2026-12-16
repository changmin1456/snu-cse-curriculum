# 대학생 커리큘럼 관리 서비스

서울대학교 컴퓨터공학부 21학번 기준으로 졸업 요건을 확인하고 남은 학기를 설계하는 웹사이트입니다.

## 실행

```bash
uv venv .venv
uv pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload
```

브라우저에서 http://127.0.0.1:8000 을 엽니다.

## AI 추천 연결

터미널에서 `ant auth login`으로 로그인하거나 `ANTHROPIC_API_KEY`를 설정한 뒤 서버를 실행합니다.
추천을 누를 때마다 API 요금이 나옵니다. 연결하지 않으면 직무별 기본 추천을 보여 줍니다.

## 테스트

```bash
.venv/bin/python -m pytest
node --test tests/js/*.test.mjs
```

## 폴더

- `app/routers`: API 주소
- `app/services`: 성적표 읽기, 졸업 판정, 수강 계획 검사, 과목 추천
- `app/models`: 요청과 응답 형식
- `data/snu-cse/2021`: 과목, 졸업요건, 선수 관계, 직무별 기본 추천
- `docs/graduation-mission.md`: 졸업 미션 설계와 시연 순서
- `docs/references`: 학교 원본 PDF
- `public`: 화면 (HTML, CSS, JavaScript)

## 크롤링 방지

`app/guard.py`에서 모든 요청을 검사합니다.

| 기능 | 막는 것 |
| --- | --- |
| User-Agent 검사 | requests, curl, Scrapy, 창 없는 Chrome처럼 스스로 이름을 밝히는 도구 |
| 서명한 방문 쿠키 | 페이지를 열지 않고 API만 부르는 요청 |
| 1분, 하루 누적 한도 | 같은 IP의 반복 요청. AI 추천은 1분 5회, 하루 50회 |
| 허니팟 | 숨긴 링크까지 따라가는 크롤러. 10분 동안 차단 |

- User-Agent를 바꾸고 첫 페이지에서 쿠키를 받는 크롤러나 실제 브라우저를 조작하는 도구는 한도 안에서 수집할 수 있습니다.
- 과목 데이터는 요청 한 번에 모두 내려가므로 한도로 숨길 수 없습니다. 감춰야 할 데이터는 이 API에 넣지 않습니다.
- 한도는 서버 메모리에 기록합니다. 서버를 다시 켜면 지워지고, 프로세스를 여러 개 켜면 따로 셉니다.
- 프록시 뒤에 배포할 때는 uvicorn의 `--proxy-headers`와 `--forwarded-allow-ips`를 설정해야 실제 IP로 셉니다.

## 알아둘 점

- 실제 서울대 성적표 PDF로는 아직 시험하지 못했습니다. 읽은 결과를 화면에서 확인하고 고쳐야 합니다.
- 스캔한 이미지 PDF는 읽을 수 없습니다.
- 선수 관계 중 점선은 공식 자료가 아닌 권장 순서입니다.
- 학기당 최대 18학점은 화면에서 바꿀 수 있는 기본값입니다.
- 시간표 자동 생성과 친구 공유는 아직 없습니다.
