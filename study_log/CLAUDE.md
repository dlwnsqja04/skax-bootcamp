# CLAUDE.md

이 파일은 Claude Code(claude.ai/code)가 `study_log/` 폴더에서 작업할 때 참고하는 안내서입니다. 저장소 전체 안내는 상위 폴더의 `CLAUDE.md`를 보세요.

## 1. 프로젝트 설명

**공부일지 퀘스트**: 2D 도트 RPG처럼 꾸민 공부일지 웹페이지입니다. 공부 시간을 경험치로 바꿔서 게임하듯 공부 습관을 기르는 것이 목적입니다. HTML 파일 하나로 되어 있습니다. 데이터는 브라우저(`localStorage`)에만 저장됩니다.

**기능**

| 요구 사항 | 페이지 기능 |
|---|---|
| 손공부 시간 (뽀모도로) | **집중 전투**: 집중하는 동안 용사가 슬라임을 공격하고, 남은 시간만큼 슬라임 HP가 줄어듭니다. 세션이 끝나면 VICTORY!가 뜨고 일지에 자동으로 기록됩니다. 휴식 시간에는 모닥불 장면이 나옵니다. |
| 무엇을 공부할 건지 | **퀘스트**: 마감일과 목표 뽀모도로 수를 정합니다. ⚔ 버튼을 누르면 그 퀘스트로 바로 전투를 시작합니다. |
| 무엇을 공부했는지 | **모험 일지**: 날짜, 주제, 시간, 배운 내용을 적습니다. 검색할 수 있습니다. |
| 추가 기능 | 모험 달력(공부한 양만큼 칸 색이 진해짐), 레벨·EXP·칭호, 업적 13개, 오늘의 목표와 통계, 세이브 파일(JSON) 받기·불러오기, 효과음·알림, <kbd>Space</kbd> 단축키 |

**동작 방식**
- **타이머**: 남은 시간을 `endAt - Date.now()`로 계산합니다. 그래서 탭이 백그라운드에 있어도 정확하고, 새로고침해도 이어집니다. 페이지를 닫아 둔 사이에 끝난 세션은 다음에 열 때 기록됩니다. 집중 세션을 정해진 횟수(기본 4번)만큼 마치면 긴 휴식이 오고, 긴 휴식 직전 전투에는 킹 슬라임이 나옵니다.
- **공격 모션**: 집중하는 동안 1.3~2초마다 한 번 공격합니다. 용사가 돌진하고, 공격 프레임으로 바뀌고, 베기 궤적과 데미지 숫자와 파편이 나오고, 몬스터가 하얗게 번쩍입니다. 15% 확률로 크리티컬(X자 베기, 화면 흔들림)이 나옵니다.
- **자동 기록**: 뽀모도로가 끝나면 같은 날, 같은 주제의 일지에 시간을 더합니다. 주제가 진행 중인 퀘스트 이름과 같으면 그 퀘스트의 뽀모도로 수도 올라갑니다.
- **경험치**: EXP = 공부한 분 + 뽀모도로 × 5 + 완료한 퀘스트 × 10입니다. 레벨 L에서 다음 레벨까지 필요한 EXP는 `50 + 25 × (L − 1)`입니다. EXP, 레벨, 연속일, 업적은 저장하지 않고 기록에서 매번 다시 계산합니다.
- **스프라이트**: 이미지 파일 대신 문자열 배열로 그립니다. 문자 하나가 픽셀 하나이고 `.`은 투명입니다. `sprite()`가 이것을 SVG로 바꿉니다. 같은 그림에 색만 바꿔서 다른 몬스터를 만듭니다.

**데이터 형식** (`localStorage`)

| 키 | 내용 |
|---|---|
| `study-logs` | 일지 배열 `{id, date, subject, text, minutes, pomos, src:'pomo'\|'manual'}` |
| `study-todos` | 퀘스트 배열 `{id, text, due, goal, pomos, done, doneAt}` |
| `study-settings` | 타이머 설정 `{focus, short, long, every, goal, auto, sound}` |
| `study-timer` | 타이머 상태 `{mode, running, endAt, left, total, count, subject}` |
| `study-hero` | 캐릭터 이름, 마지막으로 확인한 레벨과 업적(새 레벨업·업적 알림용) |

날짜는 로컬 시간 기준 `'YYYY-MM-DD'` 문자열입니다. 세이브 파일은 이 데이터를 `app: 'study-log'` 표시가 붙은 JSON으로 묶은 것입니다.

## 2. 자주 쓰는 명령어

- 브라우저에서 열기:
  ```sh
  open study_log/study-log.html
  ```
- JS 문법 검사:
  ```sh
  sed -n '/<script>/,/<\/script>/p' study_log/study-log.html | sed '1d;$d' > /tmp/check.js && node --check /tmp/check.js
  ```
- 브라우저 창 없이 스크린샷 찍기:
  ```sh
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --screenshot=<out.png> --window-size=1300,1700 --virtual-time-budget=3000 "file://$PWD/study_log/study-log.html"
  ```
  - 헤드리스 Chrome의 창 너비는 최소 500px입니다. 그보다 좁게 찍은 화면은 잘려 보이지만 실제로 넘치는 것은 아닙니다.
  - 헤드리스에서는 CSS 애니메이션이 진행되지 않습니다. 애니메이션을 보려면 `document.getAnimations()`로 멈추고 `currentTime`을 직접 정한 뒤 찍습니다.
  - 예시 데이터로 보려면 파일을 임시 폴더에 복사하고, `<script>` 앞에 `localStorage.setItem(...)`을 넣은 뒤 찍습니다.
- 타이머 빨리 확인하기: 페이지의 **타이머 설정**에서 집중 시간을 1분으로 바꿉니다.

## 3. 파일 구조

```
study_log/
├── study-log.html   페이지 전체 (CSS, HTML, JS가 모두 이 파일 안에 있음)
└── CLAUDE.md        이 안내서
```

**`study-log.html` 안의 위치** (각 구역은 주석 제목으로 찾습니다)

| 무엇 | 어디 |
|---|---|
| 색 팔레트, 글꼴 | `<style>` → `/* 팔레트 */` |
| 픽셀 테두리·버튼·입력창 공통 모양 | `<style>` → `/* 픽셀 테두리 */` |
| 상단 캐릭터 바 | `<style>` → `/* HUD */`, 마크업 `<header class="win hud">` |
| 전투 화면 (타이머) | `<style>` → `/* 전투(뽀모도로) */`, 마크업 `<section aria-labelledby="h-battle">` |
| 공격 모션 애니메이션 | `<style>` → `/* 공격 모션 */` |
| 오늘의 현황 | `<style>` → `/* 현황 */`, 마크업 `h-stat` 섹션 |
| 업적 | `<style>` → `/* 업적 */`, 마크업 `h-ach` 섹션 |
| 모험 달력 | `<style>` → `/* 달력 */`, 마크업 `h-cal` 섹션 |
| 퀘스트, 모험 일지 | `<style>` → `/* 퀘스트 · 일지 공통 */`, 마크업 `h-quest`, `h-log` 섹션 |
| 세이브 파일 버튼 | 마크업 `<footer class="foot">` |
| 토스트, 레벨업 창 | `<style>` → `/* 토스트 · 대화상자 */`, 마크업 `#toast`, `#lvDlg` |
| 공통 도우미 (`$`, `el`, `load`, `save`, 날짜 함수 `dk`·`parseDk`·`addDays`) | `<script>` → `// ===== 유틸 =====` |
| 스프라이트 그림과 `sprite()` (`PAL`, `HERO`, `HERO_ATK`, `SLASH`, `SLIME`, `KING`, `FIRE`, `MONS` …) | `// ===== 도트 스프라이트 =====` |
| 설정 기본값 `DEF`, 데이터 불러오기, 날짜별 합계 `aggregate()`, 연속일 `streaks()` | `// ===== 데이터 =====` |
| 레벨 계산 `levelOf()`, 칭호 `TITLES`, 합계 `totals()`, 업적 목록 `ACHS` | `// ===== 레벨 · 칭호 · 업적 =====` |
| 화면 그리기 `renderAll()`과 각 `render*()`, 레벨업·업적 알림 `checkProgress()` | `// ===== 렌더링 =====` |
| 알림 메시지 `toast()` | `// ===== 토스트 =====` |
| 효과음 `sfx()`, 브라우저 알림 `notify()` | `// ===== 소리 · 알림 =====` |
| 타이머 상태 `T`, `startT()`·`pauseT()`·`setMode()`, 기록 `logStudy()`, 완료 `complete()`, 공격 `attack()`, 장면 `buildScene()`, `renderTimer()`·`renderClock()`·`tick()`, 타이머 설정 | `// ===== 뽀모도로 타이머 =====` |
| 퀘스트 등록·완료 `toggleTodo()` | `// ===== 퀘스트 =====` |
| 일지 쓰기·수정 `openLogForm()` | `// ===== 일지 =====` |
| 달력 달 이동 | `// ===== 달력 이동 =====` |
| 캐릭터 이름 바꾸기 | `// ===== 캐릭터 이름 =====` |
| 세이브 파일 받기·불러오기 | `// ===== 세이브 파일 =====` |
| <kbd>Space</kbd> 단축키 | `// ===== 단축키 =====` |
| 첫 화면 그리기, 타이머 시작 | `// ===== 시작 =====` |

## 4. 규칙

**파일과 의존성**
- 페이지는 `study-log.html` 한 파일로 유지합니다. CSS와 JS를 별도 파일로 나누지 않습니다.
- 외부에서 불러오는 것은 Google Fonts(`Press Start 2P`, `Do Hyeon`)뿐입니다. 라이브러리, CDN, 이미지 파일을 추가하지 않습니다.
- 빌드 도구와 패키지 매니저를 쓰지 않습니다.

**언어**
- UI 문구, 코드 주석, 사용자에게 보이는 오류 메시지는 한국어로 작성합니다.

**디자인**
- 테마는 다크 테마 하나만 둡니다.
- 색은 팔레트 CSS 변수(`--k`, `--yel`, `--grn`, `--red` …)만 씁니다. 새 색을 직접 적지 않습니다.
- 숫자와 영문에는 `Press Start 2P`(`.pf` 클래스)를, 한글에는 `Do Hyeon`을 씁니다.
- 테두리는 `border`가 아니라 4방향 `box-shadow`로 그립니다. `border-radius`는 쓰지 않습니다.
- 애니메이션은 `steps()`로 끊어서 움직입니다.
- `prefers-reduced-motion`이 켜져 있으면 모든 애니메이션을 끕니다. 새 애니메이션도 이 규칙을 따릅니다.

**스프라이트**
- 그림은 이미지 파일이 아니라 문자열 배열로 정의하고 `sprite()`로 그립니다.
- 새 색 문자가 필요하면 `PAL`에 추가합니다.
- 다른 색의 몬스터는 그림을 복사하지 않고 `pal` 인자로 색만 바꿉니다.
- 크기는 SVG가 아니라 감싸는 요소의 `width`로 정합니다.
- 번갈아 보여 주는 프레임(대기·공격)은 폭을 같게 맞춥니다(`padTo()`).

**코드**
- 사용자 입력은 `el()`의 `text` 옵션(textContent)으로만 화면에 넣습니다. `html` 옵션과 `innerHTML`은 정적 스프라이트에만 씁니다.
- 날짜는 `dk()`, `parseDk()`, `addDays()`로만 다룹니다. `toISOString()`은 UTC 기준이라 쓰지 않습니다.
- EXP, 레벨, 연속일, 업적은 저장하지 않습니다. 항상 `totals()`에서 계산합니다.
- 데이터를 바꾼 뒤에는 `renderAll()`을 부릅니다.
- 장면(`buildScene()`)은 모드나 몬스터가 바뀔 때만 다시 만듭니다. 매 틱마다 다시 만들면 애니메이션이 끊깁니다.
- 요소 위치를 잴 때는 `offsetLeft`/`offsetWidth`를 씁니다. `getBoundingClientRect()`는 진행 중인 transform이 섞여 값이 틀어집니다.
- `[hidden]{display:none!important}`를 지우지 않습니다. 이 규칙이 없으면 `display`를 지정한 요소에 `hidden`이 먹히지 않습니다.
- `localStorage` 키 이름은 `study-` 접두사를 붙입니다.

**테스트**
- 테스트용 코드나 예시 데이터는 원본 파일에 남기지 않습니다. 복사본에서만 씁니다.
