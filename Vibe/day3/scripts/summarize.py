"""보고서 폴더의 PDF 여러 개를 AI(Claude)로 한 번에 요약하고, 요약 속 숫자를 원문과 대조하는 스크립트.

요약 규칙 (강의 자료 4-4)
- 문서마다 3줄 요약, 핵심 숫자는 그 숫자가 나온 쪽 번호와 함께 (예: 87.5% (p.2))
- 마지막에 문서들의 공통점과 차이를 표로
- 결과는 요약.md 로 저장

검증 (강의 자료 4-5)
- 요약에서 쪽 번호가 붙은 숫자를 뽑아, 그 문서의 그 쪽에 실제로 있는지 확인해 요약.md 끝에 적는다.

요약은 이 컴퓨터에 로그인된 Claude Code(`claude -p`)를 불러서 만든다.

사용법:
    python3 scripts/summarize.py --preview    # 읽을 문서만 보여 줌 (AI 호출 안 함)
    python3 scripts/summarize.py              # 요약 후 요약.md 저장
"""

import argparse
import logging
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

from pypdf import PdfReader

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
logging.getLogger("pypdf").setLevel(logging.ERROR)

NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
PAGE_REF = re.compile(r"\(p\.?\s*(\d+)\)")

PROMPT = """아래는 PDF 보고서 {count}개의 원문이다. 각 쪽 앞에 [파일명 p.쪽번호] 표시가 있다.
다음 형식의 마크다운으로만 답해라. 다른 설명은 쓰지 마라.

# 보고서 요약

## <파일명>
- 요약 문장 1
- 요약 문장 2
- 요약 문장 3

(문서마다 반복. 정확히 3줄.)

## 공통점과 차이
| 항목 | 내용 |
|---|---|
(공통점 행과 차이 행)

규칙:
- 숫자는 원문에 있는 그대로만 쓰고, 숫자를 쓴 문장 끝에는 그 숫자가 나온 쪽을 (p.2) 형식으로 붙여라.
- 원문에 없는 내용, 추측, 계산한 숫자는 쓰지 마라.
- 한국어로 써라.

원문:
{documents}
"""


def nfc(text):
    return unicodedata.normalize("NFC", text or "")


def load_reports(folder: Path):
    """[(파일명, [쪽별 글자])] 목록."""
    reports = []
    for path in sorted(folder.glob("*.pdf"), key=lambda p: nfc(p.name)):
        pages = [nfc(p.extract_text()) for p in PdfReader(path).pages]
        reports.append((nfc(path.name), pages))
    return reports


def ask_claude(prompt):
    if not shutil.which("claude"):
        sys.exit("오류: claude 명령을 찾지 못했습니다. Claude Code 가 설치·로그인돼 있어야 합니다.")
    result = subprocess.run(["claude", "-p", "--output-format", "text"],
                            input=prompt, text=True, capture_output=True)
    if result.returncode != 0 or not result.stdout.strip():
        sys.exit(f"오류: 요약에 실패했습니다 → {result.stderr.strip() or '응답 없음'}")
    return result.stdout.strip()


def verify(summary, reports):
    """쪽 번호가 붙은 숫자가 그 문서 그 쪽에 있는지 확인한다. (확인됨, 확인 안 됨) 목록."""
    pages_by_name = {name: pages for name, pages in reports}
    stem_to_name = {Path(name).stem: name for name in pages_by_name}
    current = None
    ok, bad = [], []
    for line in summary.splitlines():
        if line.startswith("## "):
            title = line[3:].strip()
            current = next((n for s, n in stem_to_name.items() if s in title or title in s), None)
            continue
        if current is None:
            continue
        start = 0
        for ref in PAGE_REF.finditer(line):  # 쪽 표시 앞까지의 글을 그 쪽과 짝짓는다
            page_no = int(ref.group(1))
            body = line[start:ref.start()]
            start = ref.end()
            pages = pages_by_name[current]
            source = pages[page_no - 1].replace(",", "") if 1 <= page_no <= len(pages) else ""
            for num in NUMBER.findall(body):
                item = f"{current} p.{page_no}: {num}"
                (ok if num.replace(",", "") in source else bad).append(item)
    return ok, bad


def main():
    parser = argparse.ArgumentParser(description="PDF 보고서들을 한 번에 요약합니다.")
    parser.add_argument("folder", nargs="?", default=str(BASE / "복사 및 백업" / "보고서"))
    parser.add_argument("-o", "--output", default=str(BASE / "output" / "보고서요약" / "요약.md"))
    parser.add_argument("--preview", action="store_true", help="읽을 문서만 보여 주고 요약하지 않습니다")
    args = parser.parse_args()

    folder = Path(args.folder).expanduser().resolve()
    output = Path(args.output).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    reports = load_reports(folder)
    if not reports:
        sys.exit(f"오류: PDF 파일이 없습니다 → {folder}")

    if args.preview:
        print("[미리보기] 아직 요약하지 않았습니다 (AI 호출 안 함).")
        print(f"  읽을 문서: {len(reports)}개 ({folder.name}/)")
        for name, pages in reports:
            print(f"    {name}  ({len(pages)}쪽, {sum(len(p) for p in pages):,}자)")
        print("  문서마다 3줄 요약 + 핵심 숫자와 쪽 번호 + 공통점과 차이 표")
        print(f"  저장할 파일: {output.name}" + (" (이미 있어서 새로 덮어씀)" if output.exists() else ""))
        return

    documents = "\n\n".join(f"[{name} p.{i}]\n{text}"
                            for name, pages in reports for i, text in enumerate(pages, 1))
    print(f"문서 {len(reports)}개를 Claude 로 요약하는 중… (1분쯤 걸릴 수 있습니다)")
    sys.stdout.flush()
    summary = ask_claude(PROMPT.format(count=len(reports), documents=documents))

    ok, bad = verify(summary, reports)
    lines = [summary, "", "---", "", "## 숫자 검증 (원문 쪽과 대조)",
             f"- 확인된 숫자: {len(ok)}개", f"- 원문에서 찾지 못한 숫자: {len(bad)}개"]
    lines += [f"  - ⚠️ {item}" for item in bad]
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(summary)
    print(f"\n숫자 검증: 확인 {len(ok)}개, 원문에서 못 찾음 {len(bad)}개")
    for item in bad:
        print(f"  ⚠️ {item}")
    print(f"저장 → {output.name}")


if __name__ == "__main__":
    main()
