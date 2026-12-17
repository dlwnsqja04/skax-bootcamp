"""PDF를 목차 기준으로 장마다 따로 저장하는 스크립트.

- 첫 쪽의 '목차' 아래 항목(예: '1. 1장 학과 소개')을 장 제목으로 읽는다.
- 각 장은 제목으로 시작하는 쪽부터 다음 장 직전 쪽까지다.
- 원본 PDF는 고치지 않고, 결과는 output/<PDF 이름>/ 에 '1장_학과소개.pdf' 식으로 저장한다.

사용법:
    python3 scripts/split_pdf.py              # 학과안내.pdf
    python3 scripts/split_pdf.py 파일.pdf
"""

import argparse
import logging
import re
import sys
import unicodedata
from pathlib import Path

from pypdf import PdfReader, PdfWriter

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
logging.getLogger("pypdf").setLevel(logging.ERROR)


def text_of(page):
    return unicodedata.normalize("NFC", page.extract_text() or "")


def read_toc(reader):
    """첫 쪽 '목차' 아래의 장 제목 목록."""
    lines = [l.strip() for l in text_of(reader.pages[0]).splitlines()]
    if "목차" not in lines:
        sys.exit("오류: 첫 쪽에서 '목차'를 찾지 못했습니다.")
    titles = []
    for line in lines[lines.index("목차") + 1:]:
        m = re.match(r"^\d+\.\s*(.+)$", line)
        if m:
            titles.append(m.group(1).strip())
    return titles


def chapter_ranges(reader, titles):
    """(제목, 시작 쪽, 끝 쪽) 목록. 쪽 번호는 0부터."""
    starts = []
    for title in titles:
        for i in range(1, len(reader.pages)):
            first = text_of(reader.pages[i]).strip().splitlines()[:1]
            if first and first[0].strip() == title:
                starts.append(i)
                break
        else:
            sys.exit(f"오류: '{title}' 로 시작하는 쪽을 찾지 못했습니다.")
    ends = [s - 1 for s in starts[1:]] + [len(reader.pages) - 1]
    return list(zip(titles, starts, ends))


def main():
    parser = argparse.ArgumentParser(description="PDF를 목차 기준으로 장마다 나눕니다.")
    parser.add_argument("pdf", nargs="?", default=str(BASE / "복사 및 백업" / "학과안내.pdf"))
    args = parser.parse_args()

    src = Path(args.pdf).expanduser().resolve()
    reader = PdfReader(src)
    out_dir = BASE / "output" / unicodedata.normalize("NFC", src.stem)
    out_dir.mkdir(parents=True, exist_ok=True)

    for title, start, end in chapter_ranges(reader, read_toc(reader)):
        # '1장 학과 소개' → '1장_학과소개.pdf'
        head, _, rest = title.partition(" ")
        name = f"{head}_{rest.replace(' ', '')}.pdf"
        writer = PdfWriter()
        for i in range(start, end + 1):
            writer.add_page(reader.pages[i])
        with open(out_dir / name, "wb") as f:
            writer.write(f)
        pages = f"{start + 1}쪽" if start == end else f"{start + 1}~{end + 1}쪽"
        print(f"  {title}  ({pages})  →  {out_dir.relative_to(BASE)}/{name}")


if __name__ == "__main__":
    main()
