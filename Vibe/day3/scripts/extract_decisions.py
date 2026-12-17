"""회의록(Word)들에서 결정 사항을 뽑아 결정사항정리.xlsx 로 정리하는 스크립트.

회의록마다 결정 사항을 적는 방식이 달라서 네 가지 형식을 모두 읽는다.
  1) 글머리표:  '내용 (담당: 이름, 기한: 11/10)'
  2) 표:        '결정 내용 | 담당자 | 기한' 표
  3) 번호 목록: '1) 내용 / 담당 이름 / 12/20까지'   (제목이 '결정사항'처럼 붙어 있기도 함)
  4) 없음:      '이번 회의에서는 결정된 사항이 없다.' → 0건

- 기한은 월/일만 적혀 있어서 회의 연도를 붙인다. 기한의 월이 회의 월보다 앞이면 다음 해로 본다
  (예: 2026-12-02 회의의 '3/06' → 2027-03-06).
- 결과 시트: 결정사항(기한 빠른 순) / 회의록별 건수(결정 사항이 없으면 0건)

사용법:
    python3 scripts/extract_decisions.py
"""

import argparse
import re
import sys
import unicodedata
from datetime import date
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)

BULLET = re.compile(r"^(?P<what>.+?)\s*\(담당:\s*(?P<who>[^,]+),\s*기한:\s*(?P<due>\d{1,2}/\d{1,2})\)\s*$")
NUMBERED = re.compile(r"^\d+\)\s*(?P<what>.+?)\s*/\s*담당\s+(?P<who>.+?)\s*/\s*(?P<due>\d{1,2}/\d{1,2})\s*까지\s*$")
MEETING_DATE = re.compile(r"일시:\s*(\d{4})-(\d{2})-(\d{2})")


def nfc(text):
    return unicodedata.normalize("NFC", text or "").strip()


def body_items(doc):
    """본문의 문단과 표를 문서에 나온 순서대로 돌려준다."""
    for child in doc.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            yield Paragraph(child, doc)
        elif tag == "tbl":
            yield Table(child, doc)


def due_date(meeting: date, text: str) -> date:
    month, day = (int(x) for x in text.split("/"))
    year = meeting.year + (1 if month < meeting.month else 0)
    return date(year, month, day)


def read_minutes(path: Path):
    """(회의 날짜, 결정 사항 목록, 형식) 을 돌려준다. 결정 사항은 (내용, 담당자, 기한 문자열)."""
    doc = Document(path)
    meeting, decisions, kinds = None, [], set()
    in_section = False
    for item in body_items(doc):
        if isinstance(item, Paragraph):
            text = nfc(item.text)
            if meeting is None and (m := MEETING_DATE.search(text)):
                meeting = date(*(int(x) for x in m.groups()))
            if item.style.name.startswith("Heading"):
                in_section = text.replace(" ", "") == "결정사항"
                continue
            if not in_section or not text:
                continue
            if m := BULLET.match(text):
                kinds.add("글머리표")
            elif m := NUMBERED.match(text):
                kinds.add("번호 목록")
            elif "결정된 사항이 없" in text:
                kinds.add("없음")
                continue
            else:
                sys.exit(f"오류: {nfc(path.name)} 의 결정 사항을 읽지 못했습니다 → {text}")
            decisions.append((m["what"], m["who"].strip(), m["due"]))
        else:  # 표: 머리글에 '결정 내용'이 있는 표만 읽는다 (위치가 제목 아래가 아니어도 됨)
            rows = [[nfc(c.text) for c in r.cells] for r in item.rows]
            header = [h.replace(" ", "") for h in rows[0]]
            if "결정내용" not in header:
                continue
            kinds.add("표")
            iw, ih, idue = header.index("결정내용"), header.index("담당자"), header.index("기한")
            for r in rows[1:]:
                if any(r):
                    decisions.append((r[iw], r[ih], r[idue]))
    if meeting is None:
        sys.exit(f"오류: {nfc(path.name)} 에서 회의 날짜를 찾지 못했습니다.")
    return meeting, decisions, ", ".join(sorted(kinds)) or "없음"


def style_header(ws):
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F3864")
        cell.alignment = Alignment(horizontal="center")
    ws.freeze_panes = "A2"


def main():
    parser = argparse.ArgumentParser(description="회의록에서 결정 사항을 모읍니다.")
    parser.add_argument("folder", nargs="?", default=str(BASE / "복사 및 백업" / "회의록"))
    parser.add_argument("-o", "--output", default=str(BASE / "output" / "회의록" / "결정사항정리.xlsx"))
    args = parser.parse_args()

    files = sorted(Path(args.folder).glob("*.docx"), key=lambda p: nfc(p.name))
    files = [f for f in files if not f.name.startswith("~$")]
    if not files:
        sys.exit("오류: 회의록 파일이 없습니다.")

    rows, counts = [], []
    for path in files:
        meeting, decisions, kind = read_minutes(path)
        counts.append([nfc(path.name), meeting, len(decisions), kind])
        for what, who, due in decisions:
            rows.append([meeting, what, who, due_date(meeting, due)])
    rows.sort(key=lambda r: (r[3], r[0]))  # 기한 빠른 순

    wb = Workbook()
    ws = wb.active
    ws.title = "결정사항"
    ws.append(["회의 날짜", "결정 내용", "담당자", "기한"])
    for r in rows:
        ws.append(r)
    for row in ws.iter_rows(min_row=2):
        row[0].number_format = row[3].number_format = "yyyy-mm-dd"
    style_header(ws)
    for col, width in zip("ABCD", (13, 46, 16, 13)):
        ws.column_dimensions[col].width = width

    ws2 = wb.create_sheet("회의록별 건수")
    ws2.append(["회의록", "회의 날짜", "결정 사항 수", "적는 방식"])
    for c in counts:
        ws2.append(c)
    ws2.append(["합계", None, sum(c[2] for c in counts), None])
    ws2.cell(ws2.max_row, 1).font = ws2.cell(ws2.max_row, 3).font = Font(bold=True)
    for row in ws2.iter_rows(min_row=2):
        row[1].number_format = "yyyy-mm-dd"
    style_header(ws2)
    for col, width in zip("ABCD", (26, 13, 13, 12)):
        ws2.column_dimensions[col].width = width

    output = Path(args.output).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)

    print(f"회의록 {len(files)}개 → {output.name}")
    for name, meeting, n, kind in counts:
        print(f"  {name}  {n}건  ({kind})")
    total = sum(c[2] for c in counts)
    print(f"결정 사항 {len(rows)}건 (회의록별 합계 {total}건)")
    if total != len(rows):
        sys.exit("오류: 회의록별 합계와 표의 행 수가 다릅니다.")


if __name__ == "__main__":
    main()
