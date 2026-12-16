# CLAUDE.md

이 파일은 Claude Code(claude.ai/code)가 `study_log/` 폴더에서 작업할 때 참고하는 안내서입니다. 저장소 전체 안내는 상위 폴더의 `CLAUDE.md`를 보세요.

## 개요

`study-log.html`은 2D 도트 RPG처럼 꾸민 **공부일지** 웹페이지입니다. 단일 HTML 파일이며 CSS와 JS가 인라인으로 들어 있습니다. 빌드 단계나 패키지는 없고, 외부에서는 Google Fonts(`Press Start 2P`, `Do Hyeon`)만 불러옵니다. 이미지 파일도 쓰지 않습니다.

| 요구 사항 | 페이지 기능 |
|---|---|
| 손공부 시간 (뽀모도로) | **집중 전투**: 집중하는 동안 용사가 슬라임을 공격하고, 시간이 줄어들수록 슬라임 HP가 줄어듭니다. 끝나면 VICTORY!와 함께 일지에 자동 기록됩니다. 휴식 시간에는 모닥불 장면이 나옵니다. |
| 무엇을 공부할 건지 | **퀘스트**: 마감일과 목표 뽀모도로 수를 정할 수 있습니다. ⚔ 버튼을 누르면 그 퀘스트로 바로 전투를 시작합니다. |
| 무엇을 공부했는지 | **모험 일지**: 날짜, 주제, 시간, 배운 내용을 적습니다. 검색도 됩니다. |
| 추가 기능 | 모험 달력(공부량에 따라 칸 색이 진해지는 잔디), 레벨·EXP·칭호, 업적 13개, 오늘의 목표와 통계, 세이브 파일(JSON) 받기·불러오기, 효과음·알림, <kbd>Space</kbd> 단축키 |

UI 문구, 코드 주석, 사용자에게 보이는 오류 메시지는 한국어로 작성합니다.

## 실행과 확인

- 브라우저에서 열기: `open study_log/study-log.html`
- 브라우저 창 없이 스크린샷 찍기:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --screenshot=<out.png> --window-size=1300,1700 --virtual-time-budget=3000 "file://$PWD/study_log/study-log.html"`
- 헤드리스 Chrome의 창 너비는 최소 500px입니다. 그보다 좁게 찍으면 잘린 화면이 나오지만 실제로 넘치는 것은 아닙니다.
- 헤드리스에서는 CSS 애니메이션이 진행되지 않습니다. 공격 모션 같은 애니메이션을 확인하려면 `document.getAnimations()`로 애니메이션을 멈추고 `currentTime`을 직접 정한 뒤 찍으세요.
- 예시 데이터로 확인하려면 파일을 복사해서 `<script>` 앞에 `localStorage.setItem(...)`을 넣은 버전을 찍으세요. 원본 파일에 테스트 코드를 남기지 않습니다.
- 타이머 동작을 빨리 보려면 페이지의 타이머 설정에서 집중 시간을 1분으로 바꾸세요.

## 구조

**도트 디자인 규칙**
- 다크 테마 하나만 있습니다. 색은 16색 팔레트 CSS 변수(`--k`, `--yel`, `--grn`, `--red` …)만 씁니다.
- 숫자와 영문에는 `Press Start 2P`(`.pf` 클래스)를, 한글에는 `Do Hyeon`을 씁니다.
- 테두리는 `border` 대신 4방향 `box-shadow`로 그려서 모서리가 깎인 픽셀 느낌을 냅니다(`.win`, `.btn`, `.in`). `border-radius`는 쓰지 않습니다.
- 애니메이션은 `steps()`로 끊어서 움직입니다. `prefers-reduced-motion`이 켜져 있으면 모두 끕니다.
- `.form`처럼 `display`를 지정한 요소에서도 `hidden` 속성이 먹히도록 `[hidden]{display:none!important}`가 들어 있습니다.

**스프라이트**: 문자열 배열(`HERO`, `HERO_ATK`, `SLIME`, `KING`, `FIRE`, `TOMATO`, `FLAME`, `CLOCKI`, `TROPHY`)로 정의합니다. 베기 궤적 `SLASH`만 코드로 생성합니다. `sprite(rows, pal)`이 이것을 `<svg shape-rendering="crispEdges">`로 바꿉니다.
- 문자 하나가 픽셀 하나이고 `.`은 투명입니다. 문자와 색의 대응은 `PAL`에 있습니다.
- `pal` 인자로 색만 바꿔 다른 몬스터를 만듭니다(`MONS`, `KING_MON`).
- 크기는 감싸는 요소의 `width`로 정합니다(`.spr`는 `width:100%`).
- 대기 프레임과 공격 프레임은 폭이 같아야 하므로 `padTo(HERO, 20)`으로 맞춥니다.

**공격 모션**: 집중 중일 때 `tick()`이 1.3~2초마다 `attack()`을 부릅니다. 탭이 숨겨져 있거나 동작 줄이기가 켜져 있으면 부르지 않습니다.
- `attack()`은 `#stage`에 `.atk` 클래스를 붙여 0.7초짜리 애니메이션을 한 번 재생합니다. 애니메이션은 용사 돌진(`dash`), 프레임 교체(`fIdle`/`fAtk`), 몬스터 피격(`hurt`), HP바 번쩍임으로 이루어집니다.
- 190ms 뒤 `#fx`에 베기 궤적, 데미지 숫자, 파편을 넣고 1초 뒤 지웁니다.
- 15% 확률로 크리티컬이 나옵니다(`.crit`: X자 베기, 화면 흔들림).
- 돌진 거리 `--reach`는 `offsetLeft`/`offsetWidth`로 잽니다. `getBoundingClientRect()`는 진행 중인 transform이 반영돼 값이 틀어지므로 쓰지 않습니다.

**데이터**: 사용자 입력은 `el()` 도우미의 `text` 옵션(textContent)으로만 넣습니다. `html` 옵션은 정적 스프라이트에만 씁니다.
- 일지: `{id, date, subject, text, minutes, pomos, src:'pomo'|'manual'}`.
  - 뽀모도로가 끝나면 `logStudy()`가 같은 날, 같은 주제의 `pomo` 일지에 시간을 더합니다.
  - 주제가 진행 중인 퀘스트 이름과 같으면 그 퀘스트의 `pomos`도 올립니다.
- 퀘스트: `{id, text, due, goal, pomos, done, doneAt}`.
- 날짜는 로컬 시간 기준 `'YYYY-MM-DD'` 문자열입니다(`dk()`, `parseDk()`, `addDays()`). `toISOString()`은 UTC 기준이라 쓰지 않습니다.
- EXP, 레벨, 연속일, 업적은 저장하지 않고 매번 `totals()`에서 계산합니다.
  - EXP = 공부한 분 + 뽀모도로 × 5 + 완료한 퀘스트 × 10
  - 필요 EXP는 `need(lv) = 50 + 25 × (lv − 1)`입니다.
  - `study-hero`에는 이름과 마지막으로 확인한 레벨·업적만 저장합니다. 새로 오른 레벨이나 새 업적이 있을 때만 알림을 띄웁니다(`checkProgress()`).
- 데이터가 바뀌면 `renderAll()`을 부릅니다. 타이머 화면은 따로 `renderTimer()`와 `renderClock()`이 그립니다.

**타이머**: 상태는 `T = {mode, running, endAt, left, total, count, subject}`입니다.
- 남은 시간은 `endAt - Date.now()`로 계산하므로 탭이 백그라운드에 있어도 정확합니다.
- 상태를 `study-timer`에 저장해서 새로고침해도 이어집니다. 페이지를 닫아 둔 사이에 끝난 세션은 다음에 열 때 `complete(true)`로 기록합니다.
- 집중 세션을 `S.every`번 마칠 때마다 긴 휴식이 옵니다. 긴 휴식 직전 전투에는 킹 슬라임이 나옵니다.
- 장면(`buildScene`)은 모드나 몬스터가 바뀔 때만 다시 만듭니다. 그래야 애니메이션이 끊기지 않습니다.

**저장**: `localStorage` 키는 `study-logs`, `study-todos`, `study-settings`, `study-timer`, `study-hero`입니다. 푸터의 세이브 파일 받기·불러오기는 이 데이터를 JSON(`app: 'study-log'`)으로 주고받습니다.
