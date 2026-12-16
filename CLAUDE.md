# CLAUDE.md

이 파일은 Claude Code(claude.ai/code)가 이 저장소에서 작업할 때 참고하는 안내서입니다.

## 개요

부트캠프 작업 공간으로, 각각 독립된 단일 파일 HTML 페이지로 이루어져 있습니다. 빌드 단계, 패키지 매니저, 린터, 테스트 러너는 없습니다. git 저장소이며(브랜치 `master`) 원격 저장소는 GitHub의 `dlwnsqja04/skax-bootcamp`(공개)입니다. `활동일지 캡쳐본/`은 `.gitignore`로 제외합니다. 각 `.html` 파일은 CSS와 JS를 인라인으로 담고 있고, 외부에서는 Google Fonts만 불러옵니다(`about-me.html`은 Tailwind CDN도 사용).

- `scientific-calculator.html`: 실시간 그래프가 있는 공학용 계산기. 메인 프로젝트입니다.
- `calculator.html`: 예전에 만든 기본 사칙연산 계산기. 손대지 말고 그대로 두세요.
- `about-me.html`: Tailwind CDN으로 만든 포트폴리오 페이지.
- `study_log/study-log.html`: 도트 RPG 콘셉트의 공부일지(뽀모도로 전투, 퀘스트, 모험 일지, 달력, 레벨·업적). 이 폴더에는 전용 안내서 `study_log/CLAUDE.md`가 따로 있으니, 이 페이지를 작업할 때는 그 파일을 따르세요.

UI 문구, 코드 주석, 사용자에게 보이는 오류 메시지는 한국어로 작성합니다. 이 원칙을 유지하세요.

## 실행과 확인

- 브라우저에서 열기: `open scientific-calculator.html`
- 브라우저 창 없이 스크린샷 찍기:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --screenshot=<out.png> --window-size=1300,1000 --virtual-time-budget=3000 "file://$PWD/scientific-calculator.html"`
- Node에서 수식 엔진 테스트하기: 엔진은 `// ===== ENGINE START =====`와 `// ===== ENGINE END =====` 표시 사이에 있고 DOM을 건드리지 않습니다. 이 부분을 잘라내고 확인할 코드를 덧붙이세요:
  ```sh
  sed -n '/ENGINE START/,/ENGINE END/p' scientific-calculator.html > /tmp/eng.js
  echo "const c=makeCompiler(); console.log(c('2^3^2')({deg:true,ans:0}))" >> /tmp/eng.js && node /tmp/eng.js
  ```
  이 표시는 그대로 두고, 그 사이에는 DOM 코드를 넣지 마세요.

## scientific-calculator.html 구조

**엔진 (`makeCompiler`)**: 재귀 하강 파서입니다. 수식 문자열을 클로저 `run(ctx)`로 컴파일하며, `ctx = { x, deg, ans }`입니다. `eval`은 절대 쓰지 않습니다. 문법은 우선순위가 낮은 것부터 높은 순으로 다음과 같습니다:
`expr (+ −)` → `term (× ÷, 암시적 곱셈)` → `unary (−)` → `power (^, 오른쪽 결합)` → `postfix (! % ² ³ ⁻¹)` → `primary`.
- `run`은 NaN, 무한대 결과, 정의역 오류가 나면 한국어 `Error`를 던집니다. `run.raw`는 이런 검사 없이 원시 값을 돌려주며 그래프 그리기에 쓰입니다. `run.usesX`는 수식에 `x`가 들어 있는지 알려 줍니다.
- 닫히지 않은 `(`는 파싱 전에 자동으로 닫힙니다.
- 암시적 곱셈은 다음 문자가 `PRIMARY_START`에 해당할 때 일어납니다. 새로운 글자로 시작하는 상수나 함수를 추가하면 그 글자도 `PRIMARY_START`에 넣으세요.

**내부 표기법**: 수식은 ASCII가 아니라 화면 표시용 유니코드 문자를 씁니다: `−` (U+2212), `×`, `÷`, `π`, `√(`, `∛(`, `sin⁻¹(`, EXP는 `E`, 오일러 수는 소문자 `e`. `normalize()`는 그래프 입력창에 타이핑한 ASCII(`-`, `*`, `/`, `sqrt`, `asin`, `pi`)를 이 표기법으로 바꿉니다. 계산기 키는 내부 표기를 바로 입력합니다.
- 새 함수를 추가하려면 네 곳에 항목을 넣어야 합니다: 엔진의 `FUNCS`, `KEYS`(키패드, 2nd 기능 자리 포함), `FN_TAIL`(백스페이스가 토큰 전체를 지우도록), 그리고 ASCII 별칭이 있다면 `normalize()`.

**계산기 상태**: 변수로 관리합니다: `expr`, `fresh`(결과가 표시된 상태), `ans`, `deg`, `shift`(2nd 모드), `err`, `note`. 디스플레이를 그리는 곳은 `show()` 하나뿐입니다. `show()`는 `previewFn`도 설정하는데, `expr`에 `x`가 있으면 점선으로 실시간 미리보기 곡선을 그리고 `requestDraw()`를 호출합니다. `x`가 들어 있는 수식에서 `=`를 누르면 계산하지 않고 `addFunc`를 통해 그래프로 보냅니다.

**그래프**: `view = {cx, cy, s}`(s = 단위당 픽셀 수)를 가진 `<canvas>`이며, `requestAnimationFrame`으로 묶어 처리하는 `requestDraw()`로 그립니다.
- 그래프는 계산기 모드와 상관없이 항상 라디안(`deg: false`)을 씁니다.
- 색은 `light-dark()`를 쓰는 CSS 변수에서 가져옵니다. `readColors()`가 숨겨진 프로브 요소를 통해 실제 색으로 바꿉니다. 캔버스 코드는 `C.*`를 써야 하며 CSS 변수를 직접 읽으면 안 됩니다.
- 각 함수는 `--s1`…`--s5`(색각 이상자도 구분 가능한 팔레트)에 대응하는 고정된 `slot`을 가집니다. 색은 목록에서의 위치가 아니라 slot을 따릅니다. 함수는 최대 5개입니다.

**저장**: `localStorage` 키는 `sci-hist`(계산 기록, 최근 30개)와 `sci-funcs`(그래프 함수)입니다. `calculator.html`은 `calc-hist`를 씁니다.
