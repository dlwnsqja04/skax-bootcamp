"""폴더 안의 PDF를 이름순(가나다순)으로 합쳐 하나의 PDF로 만드는 스크립트.

- 동명이인 파일(예: 수료증_김민준.pdf, 수료증_김민준_2.pdf)은 원래 이름 뒤에 온다.
- 원본 PDF는 읽기만 하고 고치지 않는다.
- 합친 결과의 쪽마다 책갈피(이름)를 단다.

사용법:
    python3 scripts/merge_pdf.py                                   # output/수료증/PDF → output/수료증/수료증_전체.pdf
    python3 scripts/merge_pdf.py 폴더 -o 결과.pdf
"""

import argparse
import logging
import sys
import unicodedata
from pathlib import Path

from pypdf import PdfReader, PdfWriter

BASE = Path(__file__).resolve().parent.parent  # day3 폴더 (스크립트는 scripts/ 안에 있음)
# Word 가 만든 PDF 의 사소한 구조 경고("Ignoring wrong pointing object")는 결과에 영향이 없어 숨긴다
logging.getLogger("pypdf").setLevel(logging.ERROR)


def sort_key(path: Path):
    """가나다순 정렬 키: 한글 형식(NFC)으로 맞추고, '_2' 같은 번호는 숫자로 비교한다."""
    stem = unicodedata.normalize("NFC", path.stem)
    head, _, tail = stem.rpartition("_")
    if head and tail.isdigit():
        return (head, int(tail))
    return (stem, 1)


def main():
    parser = argparse.ArgumentParser(description="PDF들을 이름순으로 합칩니다.")
    parser.add_argument("folder", nargs="?", default=str(BASE / "output" / "수료증" / "PDF"),
                        help="합칠 PDF 폴더 (기본: output/수료증/PDF)")
    parser.add_argument("-o", "--output", default=str(BASE / "output" / "수료증" / "수료증_전체.pdf"),
                        help="결과 파일 (기본: output/수료증/수료증_전체.pdf)")
    parser.add_argument("--preview", action="store_true", help="합치지 않고 순서만 보여 줍니다")
    args = parser.parse_args()

    folder = Path(args.folder).expanduser().resolve()
    output = Path(args.output).expanduser().resolve()
    files = sorted((p for p in folder.glob("*.pdf") if p.resolve() != output), key=sort_key)
    if not files:
        sys.exit(f"오류: PDF 파일이 없습니다 → {folder}")

    if args.preview:
        names = [unicodedata.normalize("NFC", p.stem) for p in files]
        print("[미리보기] 아직 합치지 않았습니다.")
        print(f"  합칠 PDF : {len(files)}개 ({unicodedata.normalize('NFC', folder.name)}/, 이름순)")
        print(f"  처음     : {', '.join(names[:3])}")
        print(f"  마지막   : {', '.join(names[-3:])}")
        print(f"  만들 파일: {output.name}" + (" (이미 있어서 새로 덮어씀)" if output.exists() else ""))
        return

    writer = PdfWriter()
    for path in files:
        start = len(writer.pages)
        for page in PdfReader(path).pages:
            writer.add_page(page)
        writer.add_outline_item(title=unicodedata.normalize("NFC", path.stem), page_number=start)
    with open(output, "wb") as f:
        writer.write(f)

    total_pages = len(PdfReader(output).pages)
    print(f"PDF {len(files)}개 → {output.name} ({total_pages}쪽)")
    print(f"  처음: {', '.join(unicodedata.normalize('NFC', p.stem) for p in files[:3])}")
    print(f"  마지막: {', '.join(unicodedata.normalize('NFC', p.stem) for p in files[-3:])}")


if __name__ == "__main__":
    main()
