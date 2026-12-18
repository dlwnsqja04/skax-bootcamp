# 4일차 실습 정리 (2026-12-18)

강의자료(`../강의자료/강의자료/중급과정_4일차_강의자료.pdf`)의 실습은 `실습/`에, 추가 실습(`../강의자료/추가자료/4일차/4일차_추가내용 및 실습.pptx`)은 `추가실습/`에 넣었습니다. 실제로 한 실습만 모았습니다. 실습문제 1~4는 강의자료의 연습 1~4(수집, 리포트, MCP, 알림)에 맞췄습니다.

```
4일차_실습/
├── README.md
├── 실습/
│   ├── 실습문제1_웹데이터수집/      collect.py, notices.csv, steam_collect.py, steam_news.csv
│   ├── 실습문제2_자동리포트/        report.py, report.html, report.pdf, steam_report.py, steam_report.html, steam_report.pdf
│   ├── 실습문제3_브라우저MCP/       3-3_브라우저MCP_추가.md, 3-5_브라우저조작_공지표.md
│   └── 실습문제4_알림과예약실행/    notify.py, run_log.txt, 4-2_스케줄러_등록.md, 4-4_Discord_알림.md
└── 추가실습/
    ├── 추가실습문제1_상세페이지읽기/    notices_detail.py, notices_detail.csv
    ├── 추가실습문제2_새글알림/          new_alert.py, 공지샘플/
    ├── 추가실습문제3_리포트HTML뜯어보기/ 기록.md
    ├── 추가실습문제4_세파일바꾸기/      index.html, style.css, app.js, 캡처/, 기록.md
    ├── 추가실습문제5_페이지넘기기/      결과.md, page1.json, page2.json, 캡처_1·2페이지.png
    ├── 추가실습문제6_검색필터/          결과.md, 캡처 2장
    ├── 추가실습문제7_실패알림/          결과.md
    └── 추가실습문제8_인쇄용/            결과.md, 수정 전·후 PDF, 여러 장 PDF, 화면 캡처
```

> GitHub에는 강의자료에서 가져온 파일(`추가실습문제2`의 `공지샘플/`, `추가실습문제4`의 미니페이지 `index.html`·`style.css`·`app.js`)을 올리지 않았습니다. 다시 실행하려면 강의자료 `4일차_추가실습파일/`에서 가져오면 됩니다.

## 폴더끼리 이어진 부분

코드가 서로를 불러다 쓰기 때문에, 각 스크립트는 자기 위치를 기준으로 다른 폴더를 찾습니다(어느 폴더에서 실행해도 결과는 각자 자기 폴더에 저장).

| 스크립트 | 가져다 쓰는 것 |
|---|---|
| 실습문제1 `collect.py` | 실습문제4 `notify.py` (실패 알림·실행 기록) |
| 실습문제2 `report.py` | 실습문제1 `notices.csv`, 실습문제4 `notify.py` (완료 알림) |
| 실습문제2 `steam_report.py` | 같은 폴더 `report.py`(디자인·차트), 실습문제1 `steam_collect.py`·`steam_news.csv` |
| 추가실습문제1 `notices_detail.py` | 실습문제1 `collect.py` (목록 파서·요청 함수) |

추가실습 6·7·8은 코드를 따로 만들지 않고 실습문제1·2의 `collect.py`, `report.py`를 고쳤습니다. 그 폴더에는 결과 기록과 캡처가 있습니다.

---

# 실습

## 실습문제1_웹데이터수집 (강의자료 9쪽 1-4, 14쪽 연습 1)

**학사공지 수집**: 목록에서 제목·날짜·링크를 모아 `notices.csv`로. robots.txt 확인, 요청 사이 1초 이상, 첫 페이지만, 제목에 장학·취업·마감이 있으면 표시.

- 대상: https://www.cu.ac.kr/plaza/notice/lesson (학사공지 수업/학적)
- robots.txt 확인 후 수집(`/plaza/` 허용), 요청 간격 1.5초, 잘린 제목(`..`)은 상세 페이지에서 보완
- 열: 구분(공지/일반), 제목, 날짜, 링크, 키워드
- 실패하면 웹훅 알림 + `run_log.txt` 기록 (추가실습문제7에서 추가)

**뉴스 키워드 수집(응용)**: Steam 뉴스(Le Mans Ultimate). 뉴스 페이지는 동적 페이지라 같은 도메인의 이벤트 목록 주소를 읽음. `api.steampowered.com`은 robots.txt가 막아 쓰지 않음 → `steam_news.csv`

## 실습문제2_자동리포트 (강의자료 20쪽 2-4, 21쪽 2-5, 25쪽 연습 2)

- `report.py` → `report.html`: 핵심 숫자 3개, 요일별 선 그래프, 키워드별 막대 그래프, 상세 표, CLAUDE.md 색, 맨 아래 생성 시각·출처
- 완료 조건: 핵심 숫자 '이번 주 공지 2건' = 상세 표 2건 (일치)
- 차트는 라이브러리 없이 인라인 SVG. 날짜를 바꿔 실행 가능(2-7): `python3 report.py --date 2026-11-18`
- PDF(2-5): A4 세로 인쇄용 스타일, Chrome으로 저장 → `report.pdf`
- 뉴스판: `steam_report.py` → `steam_report.html`, `steam_report.pdf`
- 나중에 추가된 기능: Discord 완료 알림(실습문제4), 검색·필터(추가실습문제6), 인쇄할 때 검색창 숨김(추가실습문제8)

## 실습문제3_브라우저MCP (강의자료 30쪽 3-3, 32쪽 3-5, 36쪽 연습 3)

- 3-3: `claude mcp add playwright -- npx @playwright/mcp@latest` → `claude mcp list`에서 `✔ Connected` (범위: User config)
- 3-5: playwright로 학사공지를 열어 공지 5개의 제목·마감일 표. 5개 모두 마감일 '없음'(본문은 이미지, 날짜는 첨부파일 안)
- 기록: `3-3_브라우저MCP_추가.md`, `3-5_브라우저조작_공지표.md`

## 실습문제4_알림과예약실행 (강의자료 40쪽 4-2, 42쪽 4-4, 47쪽 연습 4)

- 4-2: 매주 월요일 9시 crontab 명령을 실제 경로에 맞게 정리 (등록은 하지 않음) → `4-2_스케줄러_등록.md`
- 4-4: 리포트가 만들어지면 Discord 웹훅으로 '주간 리포트 완료, 새 공지 N건'. 웹훅 코드는 `notify.py`
  - 웹훅 주소는 이 폴더의 `.env`(`DISCORD_WEBHOOK_URL=...`)에서 읽음. 아직 만들지 않음
  - 루트 `.gitignore`에 `.env` 추가 → `git check-ignore`로 제외 확인
  - 기록: `4-4_Discord_알림.md`
- `run_log.txt`: collect.py·report.py 실행 기록 (notify.py가 이 폴더에 씀)

---

# 추가실습

## 추가실습문제1_상세페이지읽기 (기본 1)

- 최근 공지 5개만, 요청 사이 1.5초
- 상세 페이지 구조: `div.view_info > h6`(제목), `div.view_content`(본문, 대부분 이미지), `ul.attach`(첨부)
- 본문 글자가 없으면 첨부 PDF(pypdf)·HWPX를 읽어 '대상 / 기한' 한 줄 요약 → `notices_detail.csv`

## 추가실습문제2_새글알림 (기본 2)

- `seen_links.txt` = 이미 알린 공지의 링크 목록. 같은 링크는 한 번만, 날짜는 YYYY-MM-DD
- 1회차: 42건(중복 2건 제외) 중 새 공지 25건 → `공지샘플/alert.md`, seen 17 → 42건 / 2회차: '새 공지 없음'
- 처음부터 다시: `cp 공지샘플/seen_links_원본.txt 공지샘플/seen_links.txt`

## 추가실습문제3_리포트HTML뜯어보기 (기본 3)

- 개발자 도구(`Cmd + Option + I`)로 Elements·Styles·Console 확인
- HTML은 `<body>`, CSS는 `<head>`의 `<style>`, JavaScript는 맨 아래 `<script>`. 차트는 SVG 도형 태그

## 추가실습문제4_세파일바꾸기 (기본 4)

- 미니페이지 복사본에서 HTML(카드 추가) → CSS(둥근 모서리·간격) → JS(필터 버튼·건수) 순서로 수정, 단계마다 캡처
- 확인: 취업 2건, 장학 1건, 전체 4건

## 추가실습문제5_페이지넘기기 (도전 5)

- Playwright로 1페이지를 읽고 '2'를 클릭해 2페이지까지, 각 페이지 전체 화면 캡처
- 고정 공지 11건 + 일반 공지 60건(1418~1359번) 표, MCP 없이 한 collect.py 결과와 비교 세 줄

## 추가실습문제6_검색필터 (도전 6)

- 상세 표 위에 제목 검색창과 전체·장학·취업·마감 버튼. 건수는 `보이는 행 / 전체`
- 실습문제2의 생성기 `report.py`를 고쳐서 새로 만든 리포트에도 들어감
- 검색은 실제 데이터, 키워드 버튼은 시험용 데이터로 확인

## 추가실습문제7_실패알림 (도전 7)

- 실습문제1 `collect.py`: 실패(robots.txt 확인 불가, 목록 접속 실패, 결과 0건, 저장 실패) 시 웹훅으로 단계·오류·시각 알림, 기존 notices.csv는 그대로
- 주소를 일부러 틀리게 해서 두 번 시험(가짜 웹훅 서버로 도착 확인) → 원래 주소로 복구 후 정상 수집 41건

## 추가실습문제8_인쇄용 (도전 8)

- 인쇄하면 검색창·버튼이 찍히는 문제 → 실습문제2 `report.py`의 `@media print`에서 숨김
- 여러 장짜리(Steam 리포트 2장)로 차트가 안 잘리고 표 머리글이 반복되는지 확인

---

## 다시 실행하기 (어느 폴더에서 실행해도 됨, 이 폴더 기준 예시)

```
python3 실습/실습문제1_웹데이터수집/collect.py          # 학사공지 → notices.csv (실패 시 알림)
python3 실습/실습문제1_웹데이터수집/steam_collect.py    # Steam 뉴스 → steam_news.csv
python3 실습/실습문제2_자동리포트/report.py             # report.html (검색·필터, 인쇄용) + 완료 알림
python3 실습/실습문제2_자동리포트/steam_report.py       # steam_report.html
python3 추가실습/추가실습문제1_상세페이지읽기/notices_detail.py   # notices_detail.csv
python3 추가실습/추가실습문제2_새글알림/new_alert.py              # alert.md, seen_links.txt 갱신
```
