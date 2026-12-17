"""업무 자동화 도구: 오늘 만든 기능을 번호로 골라 쓰는 메뉴.

  1. 신청서 취합 (scripts/merge.py)        : 신청서 엑셀들을 output/신청서취합/참가자명단.xlsx 로 합친다
  2. 수료증 일괄 생성 (scripts/make_docs.py): 참가자명단으로 사람마다 수료증을 만든다
  3. PDF 합치기 (scripts/merge_pdf.py)      : 수료증 PDF들을 이름순으로 한 파일로 합친다
  4. 문서 요약 (scripts/summarize.py)       : 보고서 PDF들을 AI로 3줄씩 요약하고 숫자를 원문과 대조한다

각 기능은 먼저 미리보기를 보여 주고, 'y'를 입력해야 실제로 실행한다.

사용법:
    python3 tool.py
"""

import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).parent

MENU = [
    {
        "title": "신청서 취합 (merge)",
        "about": "복사 및 백업/신청서/ 의 엑셀 20개를 하나로 합쳐 output/신청서취합/참가자명단.xlsx 를 만듭니다.\n"
                 "중복 신청은 한 번만 남기고, 지운 사람은 '중복' 시트에 기록합니다.",
        "script": "merge.py",
        "preview": ["--preview"],
        "run": [],
    },
    {
        "title": "수료증 일괄 생성 (make_docs)",
        "about": "output/신청서취합/참가자명단.xlsx 의 모든 사람에게 수료증(Word)을 만들어 output/수료증/Word/ 에 저장합니다.\n"
                 "output/신청서취합/참가자명단.xlsx 가 없으면 1번을 먼저 실행하세요.",
        "script": "make_docs.py",
        "preview": ["--all", "--preview"],
        "run": ["--all"],
    },
    {
        "title": "PDF 합치기",
        "about": "output/수료증/PDF/ 의 수료증 PDF들을 이름순(가나다순)으로 합쳐 output/수료증/수료증_전체.pdf 를 만듭니다.\n"
                 "수료증 PDF가 없으면 2번을 실행한 뒤 PDF 변환(python3 scripts/make_docs.py --all --pdf)을 먼저 하세요.",
        "script": "merge_pdf.py",
        "preview": ["--preview"],
        "run": [],
    },
    {
        "title": "문서 요약",
        "about": "복사 및 백업/보고서/ 의 PDF들을 문서마다 3줄로 요약하고, 핵심 숫자에 쪽 번호를 붙여 output/보고서요약/요약.md 에 저장합니다.\n"
                 "요약은 이 컴퓨터에 로그인된 Claude Code 가 만들고, 요약 속 숫자가 원문 쪽에 있는지 자동으로 대조합니다.",
        "script": "summarize.py",
        "preview": ["--preview"],
        "run": [],
    },
]

LINE = "─" * 44


def run_script(script, options):
    """스크립트를 실행하고 성공 여부를 돌려준다."""
    sys.stdout.flush()  # 안내 문구가 스크립트 출력보다 먼저 보이게
    result = subprocess.run([sys.executable, str(BASE / "scripts" / script), *options], cwd=BASE)
    return result.returncode == 0


def ask(prompt):
    """입력을 받는다. Ctrl+C 나 Ctrl+D 를 누르면 None."""
    try:
        return input(prompt).strip()
    except (EOFError, KeyboardInterrupt):
        print()
        return None


def run_item(item):
    print(f"\n{LINE}\n▶ {item['title']}\n{item['about']}\n{LINE}")
    print("먼저 미리보기를 보여 드립니다. (아직 아무것도 바뀌지 않습니다)\n")
    if not run_script(item["script"], item["preview"]):
        print("\n미리보기 중 오류가 나서 실행하지 않았습니다. 위 메시지를 확인하세요.")
        return
    answer = ask("\n위 내용대로 실행할까요? (y = 실행 / 그 밖의 키 = 취소) > ")
    if answer is None or answer.lower() not in ("y", "yes", "ㅛ"):
        print("취소했습니다. 아무것도 바뀌지 않았습니다.")
        return
    print()
    if run_script(item["script"], item["run"]):
        print("\n✔ 완료했습니다.")
    else:
        print("\n✖ 실행 중 오류가 났습니다. 위 메시지를 확인하세요.")


def main():
    print("업무 자동화 도구")
    print("원하는 작업의 번호를 입력하고 Enter 를 누르세요. 끝내려면 0 을 입력하세요.")
    while True:
        print()
        for i, item in enumerate(MENU, start=1):
            print(f"{i}. {item['title']}")
        print("0. 끝내기")
        choice = ask("번호를 고르세요 > ")
        if choice is None or choice == "0":
            print("도구를 끝냅니다.")
            return
        if not choice:
            print("번호를 입력하세요.")
            continue
        if not choice.isdigit() or not 1 <= int(choice) <= len(MENU):
            print(f"'{choice}' 는 없는 번호입니다. 0~{len(MENU)} 중에서 고르세요.")
            continue
        run_item(MENU[int(choice) - 1])


if __name__ == "__main__":
    main()
