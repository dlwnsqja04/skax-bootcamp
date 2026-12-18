# 4-4 알림 보내기: 리포트가 만들어지면 Discord로

- 날짜: 2026-12-18
- 지시문: 리포트가 만들어지면 Discord 웹훅으로 '주간 리포트 완료, 새 공지 N건'을 보내줘. 웹훅 주소는 .env 에서 읽고 .env 는 .gitignore 에 추가해.

## 바꾼 것

- `report.py`: 리포트를 쓴 뒤 알림 전송 (전송 코드는 도전 7에서 `notify.py`의 `send_discord`로 옮김)
  - `.env`(notify.py와 같은 폴더 = 이 폴더 `실습문제4_알림과예약실행/`)의 `DISCORD_WEBHOOK_URL`을 읽어 `{"content": "주간 리포트 완료, 새 공지 N건"}`을 POST
  - N = 리포트의 '이번 주 공지' 건수
  - 표준 라이브러리(urllib)만 사용. Discord가 파이썬 기본 User-Agent를 막아서 직접 지정
  - 주소가 없으면 '알림 건너뜀', 전송 실패하면 오류를 출력하고 리포트는 그대로 둠
- 저장소 루트 `.gitignore`에 `.env` 추가 (어느 폴더의 .env든 제외)

## .env 파일 (이 폴더 `실습문제4_알림과예약실행/`에 직접 만들기)

```
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

## 확인할 것

| 항목 | 결과 |
|---|---|
| .env가 .gitignore에 들어갔는지 | 완료 — `git check-ignore -v .env` → `.gitignore:3:.env` |
| git status에 .env가 안 보이는지 | 완료 — 보이지 않음 (단, 아직 .env 파일 자체를 만들지 않은 상태) |
| 테스트 메시지가 채널에 도착하는지 | **미확인** — 웹훅 주소가 없어 실제 전송은 안 해 봄. .env를 만들고 `python3 report.py` 실행 시 `Discord 알림 전송 완료 (HTTP 204)`가 나오면 성공 |
| 실패하면 오류 내용도 알림으로 | 도전 7에서 collect.py에 추가 — `추가실습/추가실습문제7_실패알림/결과.md` |

## 실행 예 (.env 없을 때)

```
report.html 생성 (기준일 2026-12-18, 주 2026-12-14 ~)
  이번 주 공지 2건 · 키워드 포함 0건
  ...
  Discord 알림 건너뜀: .env에 DISCORD_WEBHOOK_URL이 없습니다.
```
