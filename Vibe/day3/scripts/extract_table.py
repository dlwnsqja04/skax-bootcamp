"""PDF 안의 표를 엑셀로 옮기고, 원본과 행 수가 같은지 확인하는 스크립트.

- 표의 첫 행은 머리글, 나머지는 데이터 행으로 옮긴다.
- 검증: PDF 본문 글자에서 머리글 다음 줄들을 따로 세어 엑셀 데이터 행 수와 비교한다.

사용법:
    python3 scripts/extract_table.py                          # 장학금_공고.pdf → 장학금_자격.xlsx
    python3 scripts/extract_table.py 파일.pdf -o 결과.xlsx
"""

import argparse
import logging
import sys
import unicodedata
from pathlib import Path

import pdfplumber
from openpyxl import Workbook, load_workbook

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
logging.getLogger("pdfminer").setLevel(logging.ERROR)  # 글꼴 정보 경고는 결과와 무관


def clean(value):
    return unicodedata.normalize("NFC", (value or "").replace("\n", " ")).strip()


def main():
    parser = argparse.ArgumentParser(description="PDF 표를 엑셀로 옮깁니다.")
    parser.add_argument("pdf", nargs="?", default=str(BASE / "복사 및 백업" / "장학금_공고.pdf"))
    parser.add_argument("-o", "--output", default=str(BASE / "output" / "장학금" / "장학금_자격.xlsx"))
    args = parser.parse_args()

    tables, text_lines = [], []
    with pdfplumber.open(args.pdf) as pdf:
        for page in pdf.pages:
            tables += page.extract_tables()
            text_lines += [clean(l) for l in (page.extract_text() or "").splitlines()]
    if not tables:
        sys.exit("오류: PDF에서 표를 찾지 못했습니다.")

    table = [[clean(c) for c in row] for row in tables[0]]
    header, rows = table[0], table[1:]

    wb = Workbook()
    ws = wb.active
    ws.title = "신청 자격"
    ws.append(header)
    for row in rows:
        ws.append(row)
    output = Path(args.output).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)

    # 검증 1: 저장한 엑셀을 다시 열어 데이터 행 수를 센다
    saved = load_workbook(output).active
    excel_rows = saved.max_row - 1
    # 검증 2: PDF 본문 글자에서 머리글 줄 다음, 표 데이터로 시작하는 줄을 센다
    header_line = " ".join(header)
    after = text_lines[text_lines.index(header_line) + 1:] if header_line in text_lines else []
    pdf_rows = sum(1 for line in after if any(line.startswith(r[0] + " ") for r in rows))

    print(f"표 {len(tables)}개, {len(rows)}행 추출 → {output.name}")
    print(f"  머리글: {' | '.join(header)}")
    print(f"  원본 PDF 행 수: {pdf_rows}  /  엑셀 행 수: {excel_rows}")
    if pdf_rows == excel_rows == len(rows):
        print("  검증: 원본과 행 수가 같습니다 ✔")
    else:
        sys.exit("  오류: 원본과 엑셀의 행 수가 다릅니다.")


if __name__ == "__main__":
    main()
