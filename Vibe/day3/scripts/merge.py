"""신청서 폴더의 엑셀 파일들을 하나로 합쳐 참가자명단.xlsx 를 만드는 스크립트.

결과 시트: 참가자명단 / 중복 / 집계(학과별·학년별) / 차트

규칙
- '전화번호' 열은 '연락처'로 통일한다.
- 빈 행은 버린다.
- 머리글이 1행이 아니어도 된다 ('이름' 칸이 있는 행을 머리글로 찾음).
- 이름과 연락처가 같으면 중복으로 보고 처음 나온 한 번만 남긴다.
  연락처는 숫자만 비교한다 (010-1234-5678 과 01012345678 은 같음).
- 지운 행은 '중복' 시트에 원본 파일·행 번호와 함께 기록한다.
- 원본 신청서 파일은 읽기만 하고 고치지 않는다.

사용법:
    python3 scripts/merge.py                       # 신청서/ → 참가자명단.xlsx
    python3 scripts/merge.py 폴더 -o 결과.xlsx
"""

import argparse
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.data_source import AxDataSource, NumData, NumVal, StrData, StrRef, StrVal
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill

COLUMNS = ["이름", "학과", "학년", "연락처", "신청일"]
ALIASES = {"전화번호": "연락처"}


def clean(value):
    """글자는 앞뒤 공백을 없애고, 숫자는 그대로 둔다. 빈 칸은 ''."""
    if value is None:
        return ""
    if isinstance(value, str):
        return unicodedata.normalize("NFC", value).strip()
    return value


def phone_key(phone: str) -> str:
    """비교용 연락처: 숫자만 남긴다."""
    return re.sub(r"\D", "", str(phone))


def read_applications(path: Path):
    """파일 하나를 읽어 (행 번호, {열이름: 값}) 목록과 빈 행 수를 돌려준다."""
    ws = load_workbook(path, read_only=True, data_only=True).active
    header = None
    rows, blank = [], 0
    for row_no, cells in enumerate(ws.iter_rows(values_only=True), start=1):
        values = [clean(v) for v in cells]
        if header is None:
            if "이름" in values:  # 제목 행 등은 건너뛰고 머리글을 찾는다
                header = [ALIASES.get(v, v) for v in values]
                missing = [c for c in COLUMNS if c not in header]
                if missing:
                    sys.exit(f"오류: {path.name} 에 {', '.join(missing)} 열이 없습니다.")
            continue
        if not any(values):
            blank += 1
            continue
        record = {col: values[header.index(col)] if header.index(col) < len(values) else ""
                  for col in COLUMNS}
        rows.append((row_no, record))
    if header is None:
        sys.exit(f"오류: {path.name} 에서 '이름' 머리글을 찾지 못했습니다.")
    return rows, blank


HEADER_FONT = Font(bold=True, color="FFFFFF")
HEADER_FILL = PatternFill("solid", fgColor="1F3864")  # 남색
MISSING_FILL = PatternFill("solid", start_color="FFF2CC", end_color="FFF2CC")  # 미기재: 노란색
NUMBER_FORMAT = "#,##0"  # 천 단위 쉼표


def text_width(value) -> int:
    """엑셀에서 차지하는 대략의 칸 수 (한글 등 전각 문자는 2칸)."""
    text = unicodedata.normalize("NFC", str(value if value is not None else ""))
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def write_sheet(ws, header, rows):
    """머리글(굵게, 남색 배경, 흰 글자)과 행을 쓰고, 열 너비를 내용에 맞추고, 첫 행을 고정한다."""
    ws.append(header)
    for cell in ws[1]:
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(horizontal="center", vertical="center")
    for row in rows:
        ws.append(row)
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            if isinstance(cell.value, (int, float)):
                cell.number_format = NUMBER_FORMAT
    for i in range(1, len(header) + 1):
        longest = max(text_width(ws.cell(r, i).value) for r in range(1, ws.max_row + 1))
        ws.column_dimensions[ws.cell(1, i).column_letter].width = longest * 1.1 + 3
    ws.freeze_panes = "A2"  # 첫 행은 스크롤해도 고정


def highlight_missing(ws):
    """조건부 서식: 데이터 영역의 빈 칸(미기재)을 노란색으로 칠한다."""
    if ws.max_row < 2:
        return
    last_col = ws.cell(1, ws.max_column).column_letter
    area = f"A2:{last_col}{ws.max_row}"
    ws.conditional_formatting.add(area, FormulaRule(formula=["LEN(TRIM(A2))=0"], fill=MISSING_FILL))


def write_table(ws, col, title, header, rows):
    """집계 시트의 col 번째 열부터 '제목 / 머리글 / 행 / 합계' 표를 쓴다. 데이터 행 범위를 돌려준다."""
    ws.cell(1, col, title).font = Font(bold=True, size=12)
    for j, name in enumerate(header):
        cell = ws.cell(2, col + j, name)
        cell.font, cell.fill = HEADER_FONT, HEADER_FILL
        cell.alignment = Alignment(horizontal="center", vertical="center")
    for i, row in enumerate(rows, start=3):
        for j, value in enumerate(row):
            ws.cell(i, col + j, value)
        ws.cell(i, col + 1).number_format = NUMBER_FORMAT
    total_row = 3 + len(rows)
    ws.cell(total_row, col, "합계").font = Font(bold=True)
    total = ws.cell(total_row, col + 1, sum(r[1] for r in rows))
    total.font, total.number_format = Font(bold=True), NUMBER_FORMAT
    for j in range(len(header)):
        letter = ws.cell(2, col + j).column_letter
        longest = max(text_width(ws.cell(r, col + j).value) for r in range(2, total_row + 1))
        ws.column_dimensions[letter].width = longest * 1.1 + 3
    return 3, 2 + len(rows)


def bar_chart(title, axis_title, ws, col, first, last, horizontal):
    """집계 표(ws 의 col 열 = 항목, col+1 열 = 인원)로 막대 차트를 만든다."""
    chart = BarChart()
    chart.type = "bar" if horizontal else "col"
    chart.title = title
    chart.y_axis.title = "인원 (명)"
    chart.x_axis.title = axis_title
    chart.legend = None
    chart.y_axis.majorUnit = 1
    chart.y_axis.number_format = NUMBER_FORMAT
    if horizontal:
        chart.x_axis.scaling.orientation = "maxMin"  # 표 순서대로 위에서부터
    chart.add_data(Reference(ws, min_col=col + 1, min_row=first - 1, max_row=last), titles_from_data=True)
    series = chart.series[0]
    series.graphicalProperties.solidFill = "1F3864"

    # 차트 안에 값을 미리 저장해 둔다. 엑셀은 열 때 다시 계산하지만,
    # 맥 미리보기처럼 계산하지 않는 프로그램은 이 값이 없으면 빈 차트를 보여 준다.
    labels = [str(ws.cell(r, col).value) for r in range(first, last + 1)]
    values = [ws.cell(r, col + 1).value for r in range(first, last + 1)]
    cat_ref = Reference(ws, min_col=col, min_row=first, max_row=last)
    series.cat = AxDataSource(strRef=StrRef(
        f=str(cat_ref),
        strCache=StrData(ptCount=len(labels), pt=[StrVal(idx=i, v=v) for i, v in enumerate(labels)])))
    series.val.numRef.numCache = NumData(
        formatCode="General", ptCount=len(values),
        pt=[NumVal(idx=i, v=v) for i, v in enumerate(values)])
    series.tx.strRef.strCache = StrData(ptCount=1, pt=[StrVal(idx=0, v="인원")])
    chart.width, chart.height = 18, 9
    return chart


def write_summary(ws_sum, ws_chart, kept):
    """'집계' 시트에 학과별·학년별 인원 표를, '차트' 시트에 막대 차트 두 개를 만든다."""
    depts = Counter(row[COLUMNS.index("학과")] or "(미기재)" for row in kept)
    dept_rows = sorted(depts.items(), key=lambda kv: (-kv[1], kv[0]))  # 많은 순
    grades = Counter(row[COLUMNS.index("학년")] for row in kept)
    grade_rows = [[f"{g}학년", grades[g]] for g in sorted(g for g in grades if g != "")]
    if grades.get(""):
        grade_rows.append(["(미기재)", grades[""]])

    d_first, d_last = write_table(ws_sum, 1, "학과별 인원", ["학과", "인원"], dept_rows)
    g_first, g_last = write_table(ws_sum, 3, "학년별 인원", ["학년", "인원"], grade_rows)
    ws_sum.freeze_panes = "A3"

    ws_chart.add_chart(bar_chart("학과별 인원", "학과", ws_sum, 1, d_first, d_last, True), "A1")
    ws_chart.add_chart(bar_chart("학년별 인원", "학년", ws_sum, 3, g_first, g_last, False), "A20")
    return sum(depts.values()), sum(grades.values())


def find_unclear(kept):
    """자동으로 고치지 않고 사람이 확인할 데이터 목록을 만든다."""
    i = {c: COLUMNS.index(c) for c in COLUMNS}
    notes = []
    for row in kept:
        if row[i["학년"]] == "":
            notes.append(f"학년 미기재: {row[i['이름']]} ({row[i['학과']]})")
        if " " in str(row[i["학과"]]):
            notes.append(f"학과 이름에 공백: {row[i['이름']]} → '{row[i['학과']]}'")
    names = Counter(row[i["이름"]] for row in kept)
    for name, n in names.items():
        if n > 1:
            phones = [row[i["연락처"]] for row in kept if row[i["이름"]] == name]
            notes.append(f"이름 같고 연락처 다름 (다른 사람으로 둠): {name} {phones}")
    dashed = sum(1 for row in kept if "-" in str(row[i["연락처"]]))
    if 0 < dashed < len(kept):
        notes.append(f"연락처 형식 혼재: 하이픈 있음 {dashed}명, 없음 {len(kept) - dashed}명")
    return notes


def main():
    base = Path(__file__).resolve().parent.parent  # day3 폴더
    parser = argparse.ArgumentParser(description="신청서 엑셀들을 참가자명단으로 합칩니다.")
    parser.add_argument("folder", nargs="?", default=str(base / "복사 및 백업" / "신청서"),
                        help="신청서 폴더 (기본: 복사 및 백업/신청서)")
    parser.add_argument("-o", "--output", default=str(base / "output" / "신청서취합" / "참가자명단.xlsx"),
                        help="결과 파일 (기본: output/신청서취합/참가자명단.xlsx)")
    parser.add_argument("--preview", action="store_true",
                        help="파일을 만들지 않고 결과만 미리 보여 줍니다")
    args = parser.parse_args()

    folder = Path(args.folder).expanduser().resolve()
    files = sorted(p for p in folder.glob("*.xlsx") if not p.name.startswith("~$"))
    if not files:
        sys.exit(f"오류: 엑셀 파일이 없습니다 → {folder}")

    kept, removed = [], []
    seen = {}  # (이름, 연락처 숫자) → 남긴 행의 출처
    total, blanks = 0, 0
    for path in files:
        rows, blank = read_applications(path)
        total += len(rows)
        blanks += blank
        for row_no, rec in rows:
            key = (rec["이름"], phone_key(rec["연락처"]))
            # 맥 압축 파일 이름은 한글이 자모로 분리(NFD)돼 있어 엑셀에서 깨지므로 NFC로 바꾼다
            source = f"{unicodedata.normalize('NFC', path.name)} {row_no}행"
            if key in seen:
                removed.append([rec[c] for c in COLUMNS] + [source, seen[key]])
            else:
                seen[key] = source
                kept.append([rec[c] for c in COLUMNS])

    if args.preview:
        output = Path(args.output).expanduser().resolve()
        print("[미리보기] 아직 아무 파일도 만들지 않았습니다.")
        print(f"  읽을 신청서 : {len(files)}개 ({folder.name}/)")
        print(f"  원본 총 행 수 : {total}명 (빈 행 {blanks}개는 버림)")
        print(f"  중복 수       : {len(removed)}명")
        for r in removed:
            print(f"    - {r[0]} ({r[5]}) ← {r[6]}과 같은 사람")
        print(f"  최종 인원     : {len(kept)}명")
        print(f"  만들 파일     : {output.name}" + (" (이미 있어서 새로 덮어씀)" if output.exists() else ""))
        return

    wb = Workbook()
    ws = wb.active
    ws.title = "참가자명단"
    write_sheet(ws, COLUMNS, kept)
    write_sheet(wb.create_sheet("중복"), COLUMNS + ["원본 위치", "먼저 남긴 행"], removed)
    highlight_missing(ws)
    highlight_missing(wb["중복"])
    dept_total, grade_total = write_summary(wb.create_sheet("집계"), wb.create_sheet("차트"), kept)
    output = Path(args.output).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)

    print(f"합친 파일 {len(files)}개 → {output.name}")
    print(f"  원본 총 행 수 : {total}명 (빈 행 {blanks}개는 버림)")
    print(f"  중복 수       : {len(removed)}명 ('중복' 시트에 기록)")
    print(f"  최종 인원     : {len(kept)}명")
    if total - len(removed) != len(kept):
        sys.exit("오류: 원본 행 수 - 중복 수 ≠ 최종 인원 입니다.")
    print("  검증          : 원본 - 중복 = 최종 ✔")
    if not (dept_total == grade_total == len(kept)):
        sys.exit(f"오류: 집계 합계가 최종 인원과 다릅니다 (학과 {dept_total}, 학년 {grade_total}).")
    print(f"  집계 검증     : 학과별 합계 {dept_total} = 학년별 합계 {grade_total} = 최종 ✔")

    notes = find_unclear(kept)
    if notes:
        print("\n확인이 필요한 데이터 (자동으로 고치지 않음):")
        for note in notes:
            print(f"  - {note}")


if __name__ == "__main__":
    main()
