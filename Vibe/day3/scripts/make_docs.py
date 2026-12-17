"""템플릿(.docx)과 참가자명단.xlsx 로 사람마다 문서(수료증, 참가확인서 등)를 만드는 스크립트.

규칙
- 템플릿의 {{이름}} {{학과}} {{학년}} 은 명단 값으로, {{과정명}} {{행사명}} {{발급일}} 은 아래 값으로 채운다.
- 문서 종류는 템플릿 이름에서 '_템플릿'을 뺀 것이다 (수료증_템플릿.docx → 수료증).
- 파일 이름은 '종류_이름.docx', 결과는 output/종류/Word/ 폴더에 저장한다.
- 동명이인은 명단에서 두 번째로 나온 사람부터 '_2', '_3' 을 붙인다.

기본은 샘플 3명만 만든다 (확인용): 첫 번째 사람, 이름이 가장 긴 사람, 빈 칸(미기재)이 있는 사람.
확인 후 --all 로 전체를 만든다.

PDF 변환(--pdf)은 맥에 설치된 Microsoft Word 로 한다. 결과는 output/종류/PDF/.

사용법:
    python3 scripts/make_docs.py              # 샘플 3명
    python3 scripts/make_docs.py --all        # 전체
    python3 scripts/make_docs.py --all --pdf  # 전체 + PDF 변환
    python3 scripts/make_docs.py --template "복사 및 백업/참가확인서_템플릿.docx" --all --pdf  # 다른 템플릿
"""

import argparse
import re
import shutil
import tempfile
import subprocess
import sys
import unicodedata
from pathlib import Path

from docx import Document
from openpyxl import load_workbook

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
DEFAULT_TEMPLATE = BASE / "복사 및 백업" / "수료증_템플릿.docx"
ROSTER = BASE / "output" / "신청서취합" / "참가자명단.xlsx"

COURSE = "바이브코딩 AI Agent 과정"
ISSUE_DATE = "2026년 12월 17일"

PLACEHOLDER = re.compile(r"\{\{\s*(.+?)\s*\}\}")


def load_roster():
    """참가자명단 시트를 {열이름: 값} 목록으로 읽는다."""
    ws = load_workbook(ROSTER, read_only=True, data_only=True)["참가자명단"]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() for h in next(rows)]
    people = []
    for row in rows:
        if not any(v not in (None, "") for v in row):
            continue
        people.append({h: ("" if v is None else str(v).strip()) for h, v in zip(header, row)})
    return people


def file_names(people, kind):
    """사람마다 파일 이름을 정한다. 동명이인은 두 번째부터 _2, _3 …"""
    seen = {}
    names = []
    for p in people:
        name = unicodedata.normalize("NFC", p["이름"])
        seen[name] = seen.get(name, 0) + 1
        suffix = "" if seen[name] == 1 else f"_{seen[name]}"
        names.append(f"{kind}_{name}{suffix}.docx")
    return names


def pick_samples(targets):
    """검토용 샘플: 첫 번째 사람, 이름이 가장 긴 사람, 빈 칸이 있는 사람 (겹치면 다음 사람)."""
    picked = [targets[0]]
    longest = max(targets, key=lambda t: len(t[0]["이름"]))
    candidates = [longest] + [t for t in targets if any(t[0][k] == "" for k in ("이름", "학과", "학년"))]
    candidates += targets  # 부족하면 앞에서부터 채운다
    for t in candidates:
        if len(picked) == 3:
            break
        if t not in picked:
            picked.append(t)
    return picked


def all_paragraphs(doc):
    """본문, 표 안, 머리글/바닥글의 모든 문단."""
    def walk(container):
        for p in container.paragraphs:
            yield p
        for table in getattr(container, "tables", []):
            for row in table.rows:
                for cell in row.cells:
                    yield from walk(cell)
    yield from walk(doc)
    for section in doc.sections:
        for part in (section.header, section.footer):
            yield from walk(part)


def fill(paragraph, values, missing):
    """문단 안의 {{자리}}를 값으로 바꾼다. 글자 모양(run)은 최대한 유지한다."""
    if "{{" not in paragraph.text:
        return

    def sub(match):
        key = match.group(1)
        if key not in values:
            missing.add(key)
            return match.group(0)
        return values[key]

    # 자리 표시가 run 하나 안에 있으면 그 run 만 바꿔 서식을 그대로 둔다
    for run in paragraph.runs:
        if "{{" in run.text and "}}" in run.text:
            run.text = PLACEHOLDER.sub(sub, run.text)
    # 여러 run 에 걸쳐 쪼개진 자리 표시는 첫 run 으로 합쳐서 바꾼다
    if "{{" in paragraph.text and paragraph.runs:
        text = PLACEHOLDER.sub(sub, paragraph.text)
        paragraph.runs[0].text = text
        for run in paragraph.runs[1:]:
            run.text = ""


def make_document(template, person, out_path):
    """한 사람의 문서를 만든다. 채우지 못한 자리 이름 목록을 돌려준다."""
    doc = Document(template)
    values = {
        "이름": person["이름"],
        "학과": person["학과"],
        "학년": person["학년"],
        "과정명": COURSE,
        "행사명": COURSE,
        "발급일": ISSUE_DATE,
    }
    missing = set()
    for paragraph in all_paragraphs(doc):
        fill(paragraph, values, missing)
    doc.save(out_path)
    return missing


# Word 로 docx 들을 PDF 로 저장하는 AppleScript (인자: 입력1 출력1 입력2 출력2 …)
WORD_TO_PDF = """
on run argv
    tell application id "com.microsoft.Word"
        close every document saving no
        repeat with i from 1 to (count of argv) by 2
            open (POSIX file (item i of argv))
            repeat 60 times
                if (count of documents) > 0 then exit repeat
                delay 0.5
            end repeat
            set d to document 1
            save as d file name (item (i + 1) of argv) file format format PDF
            close d saving no
        end repeat
    end tell
end run
"""


# Word 는 샌드박스 앱이라 자기 전용 폴더 밖의 파일을 열 때마다 '파일 액세스 부여' 창을 띄운다.
# 전용 폴더 안에서 변환하면 창이 뜨지 않으므로, 거기에 복사해 변환한 뒤 PDF 만 가져온다.
WORD_CONTAINER = Path.home() / "Library/Containers/com.microsoft.Word/Data/tmp"


def convert_to_pdf(docx_paths, pdf_output):
    """Word 로 PDF 를 만든다. 만든 PDF 경로 목록을 돌려준다."""
    pdf_output.mkdir(parents=True, exist_ok=True)
    WORD_CONTAINER.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="make_docs_", dir=WORD_CONTAINER))
    try:
        pairs, moves = [], []
        for i, path in enumerate(docx_paths):
            src = work / f"{i:03d}.docx"  # 한글 경로 문제를 피하려고 숫자 이름으로 복사
            out = work / f"{i:03d}.pdf"
            shutil.copy2(path, src)
            pairs += [str(src), str(out)]
            moves.append((out, pdf_output / (path.stem + ".pdf")))
        result = subprocess.run(["osascript", "-", *pairs], input=WORD_TO_PDF,
                                text=True, capture_output=True)
        if result.returncode != 0:
            sys.exit(f"오류: Word PDF 변환에 실패했습니다 → {result.stderr.strip()}")
        pdfs = []
        for out, final in moves:
            if out.exists():
                shutil.move(str(out), str(final))
                pdfs.append(final)
        return pdfs
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    parser = argparse.ArgumentParser(description="참가자마다 문서를 만듭니다.")
    parser.add_argument("--template", default=str(DEFAULT_TEMPLATE),
                        help="템플릿 파일 (기본: 수료증_템플릿.docx)")
    parser.add_argument("--all", action="store_true", help="전체 인원을 만듭니다 (없으면 샘플 3명)")
    parser.add_argument("--pdf", action="store_true", help="만든 문서를 Word 로 PDF 변환합니다")
    parser.add_argument("--preview", action="store_true",
                        help="문서를 만들지 않고 만들 파일 목록만 보여 줍니다")
    args = parser.parse_args()

    template = Path(args.template).expanduser().resolve()
    kind = unicodedata.normalize("NFC", template.stem).replace("_템플릿", "")
    output = BASE / "output" / kind / "Word"
    pdf_output = BASE / "output" / kind / "PDF"

    for path in (template, ROSTER):
        if not path.exists():
            sys.exit(f"오류: 파일이 없습니다 → {path.name}")

    people = load_roster()
    names = file_names(people, kind)
    targets = list(zip(people, names))
    if not args.all:
        targets = pick_samples(targets)

    if args.preview:
        existing = sum(1 for _, name in targets if (output / name).exists())
        print("[미리보기] 아직 아무 문서도 만들지 않았습니다.")
        print(f"  템플릿   : {unicodedata.normalize('NFC', template.name)}")
        print(f"  만들 문서: {len(targets)}개 → {output.relative_to(BASE)}/")
        for person, name in targets[:5]:
            print(f"    {name}  ({person['학과']} {person['학년']}학년)")
        if len(targets) > 5:
            print(f"    … 외 {len(targets) - 5}개")
        blank = [p["이름"] for p, _ in targets if p["학년"] == ""]
        if blank:
            print(f"  학년 빈칸: {', '.join(blank)} (공란으로 들어감)")
        if existing:
            print(f"  이미 있는 파일 {existing}개는 새로 덮어씁니다.")
        return

    output.mkdir(parents=True, exist_ok=True)
    for person, name in targets:
        missing = make_document(template, person, output / name)
        note = f"   ※ 채우지 못한 자리: {', '.join(sorted(missing))}" if missing else ""
        print(f"  {name}  ({person['학과']} {person['학년']}학년){note}")

    print(f"\n{len(targets)}개 생성 → {output.relative_to(BASE)}/")

    if args.pdf:
        print("PDF 변환 중 (Microsoft Word)…")
        pdfs = convert_to_pdf([output / name for _, name in targets], pdf_output)
        made = len(pdfs)
        print(f"PDF {made}개 생성 → {pdf_output.relative_to(BASE)}/")
        if made != len(targets):
            sys.exit(f"오류: PDF 수({made})가 문서 수({len(targets)})와 다릅니다.")
    if not args.all:
        print(f"확인 후 전체 {len(people)}명을 만들려면 --all 을 붙여 다시 실행하세요.")


if __name__ == "__main__":
    main()
