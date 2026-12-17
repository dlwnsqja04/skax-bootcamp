"""PDF의 표를 글자 인식(OCR)으로 읽어 엑셀로 옮기는 스크립트.

PDF 안의 글자 정보는 쓰지 않고, 쪽을 그림으로 바꿔서 읽는다 (스캔한 PDF와 같은 조건).
  1) 쪽을 300dpi 그림으로 바꾼다.
  2) 그림에서 표의 가로선·세로선을 찾아 칸을 나눈다.
  3) 칸마다 tesseract(한글+영어)로 글자를 읽는다.
  4) 첫 행은 머리글, 나머지는 데이터로 엑셀에 저장하고 행 수를 알려 준다.

필요: brew install tesseract tesseract-lang / pip install pypdfium2 pytesseract numpy

사용법:
    python3 scripts/ocr_table.py                          # 장학금_공고.pdf → 장학금_자격_OCR.xlsx
    python3 scripts/ocr_table.py 파일.pdf -o 결과.xlsx --page 1
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import pypdfium2 as pdfium
import pytesseract
from PIL import Image, ImageOps
from openpyxl import Workbook, load_workbook

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
DPI = 300


def line_positions(mask, axis, min_ratio):
    """mask(어두운 픽셀=True)에서 선이 지나가는 위치 목록. 붙어 있는 줄은 하나로 합친다."""
    ratio = mask.mean(axis=axis)
    idx = np.where(ratio >= min_ratio)[0]
    groups = []
    for i in idx:
        if groups and i - groups[-1][-1] <= 3:
            groups[-1].append(i)
        else:
            groups.append([i])
    return [(g[0], g[-1]) for g in groups]


def find_grid(gray):
    """표의 가로선·세로선 위치를 찾는다."""
    dark = gray < 200  # 회색 선과 글자
    # 가로선: 한 줄의 절반 이상이 어두운 행
    rows = line_positions(dark, axis=1, min_ratio=0.5)
    if len(rows) < 2:
        sys.exit("오류: 표의 가로선을 찾지 못했습니다.")
    top, bottom = rows[0][0], rows[-1][1]
    # 세로선: 표 높이의 90% 이상이 어두운 열 (표 영역 안에서만 본다)
    cols = line_positions(dark[top:bottom + 1], axis=0, min_ratio=0.9)
    if len(cols) < 2:
        sys.exit("오류: 표의 세로선을 찾지 못했습니다.")
    return rows, cols


def read_cell(img, box):
    """칸 하나를 잘라 한 줄 글자로 읽는다."""
    x0, y0, x1, y1 = box
    pad = 6  # 선이 글자로 읽히지 않게 안쪽만 자른다
    cell = img.crop((x0 + pad, y0 + pad, x1 - pad, y1 - pad))
    # 인식률을 높이려고 2배로 키우고 둘레에 흰 여백을 준다
    cell = cell.resize((cell.width * 2, cell.height * 2), Image.LANCZOS)
    cell = ImageOps.expand(cell, border=30, fill=255)
    text = pytesseract.image_to_string(cell, lang="kor+eng", config="--psm 7")
    return " ".join(text.split())


def main():
    parser = argparse.ArgumentParser(description="OCR로 PDF 표를 엑셀로 옮깁니다.")
    parser.add_argument("pdf", nargs="?", default=str(BASE / "복사 및 백업" / "장학금_공고.pdf"))
    parser.add_argument("-o", "--output", default=str(BASE / "output" / "장학금" / "장학금_자격_OCR.xlsx"))
    parser.add_argument("--page", type=int, default=1, help="표가 있는 쪽 (1부터)")
    args = parser.parse_args()

    pdf = pdfium.PdfDocument(args.pdf)
    img = pdf[args.page - 1].render(scale=DPI / 72).to_pil().convert("L")
    gray = np.array(img)

    rows, cols = find_grid(gray)
    table = []
    for (_, r0), (r1, _) in zip(rows, rows[1:]):
        table.append([read_cell(img, (c0, r0, c1, r1)) for (_, c0), (c1, _) in zip(cols, cols[1:])])

    header, data = table[0], table[1:]
    wb = Workbook()
    ws = wb.active
    ws.title = "신청 자격"
    ws.append(header)
    for row in data:
        ws.append(row)
    output = Path(args.output).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)

    saved_rows = load_workbook(output).active.max_row - 1
    print(f"OCR: 가로선 {len(rows)}개, 세로선 {len(cols)}개 → 표 {len(table)}행 × {len(cols) - 1}열")
    print(f"표 1개, {len(data)}행 추출 → {output.name} (엑셀에서 다시 센 행: {saved_rows})")
    print(f"  머리글: {' | '.join(header)}")
    for row in data:
        print(f"  {' | '.join(row)}")


if __name__ == "__main__":
    main()
