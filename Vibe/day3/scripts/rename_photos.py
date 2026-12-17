"""사진 파일 이름을 '촬영일자_순번' 형식(예: 20261103_001.jpg)으로 바꾸는 스크립트.

- 촬영일자는 JPEG의 EXIF(DateTimeOriginal)에서 읽고, 없으면 파일 이름 속 날짜
  (예: KakaoTalk_20261211_001.jpg), 그것도 없으면 파일 수정일을 쓴다.
- 실제로 바꾸면 사진 폴더 안 log.txt 에 '원래 이름 → 새 이름'을 덧붙여 기록한다.
- 같은 날짜 안에서는 촬영 시각 순서대로 001, 002, ... 순번을 붙인다.
- 확장자는 소문자로 통일한다 (.JPG → .jpg, .jpeg → .jpg).
- 외부 라이브러리 없이 표준 라이브러리만 쓴다.

기본은 미리보기(아무것도 바꾸지 않음)이고, --apply 를 붙여야 실제로 바꾼다.

사용법:
    python3 scripts/rename_photos.py                 # 사진 폴더 미리보기
    python3 scripts/rename_photos.py 경로             # 다른 폴더 미리보기
    python3 scripts/rename_photos.py 경로 --apply     # 실제로 이름 바꾸기
"""

import argparse
import re
import struct
import sys
import unicodedata
import uuid
from datetime import datetime
from pathlib import Path

PHOTO_EXTS = {".jpg", ".jpeg", ".png", ".heic", ".gif", ".webp", ".bmp", ".tif", ".tiff"}
EXT_ALIAS = {".jpeg": ".jpg", ".tiff": ".tif"}
EXIF_EXTS = {".jpg", ".jpeg"}  # EXIF를 직접 읽는 형식

TAG_DATETIME = 0x0132           # IFD0: 파일이 수정된 시각
TAG_EXIF_IFD = 0x8769           # IFD0: Exif IFD 위치
TAG_DATETIME_ORIGINAL = 0x9003  # Exif IFD: 실제 촬영 시각


def _read_tiff_dates(tiff: bytes) -> dict:
    """TIFF(EXIF 본문)에서 날짜 태그들을 {태그: 문자열}로 읽는다."""
    if tiff[:2] == b"II":
        end = "<"
    elif tiff[:2] == b"MM":
        end = ">"
    else:
        return {}

    def read_ifd(offset):
        entries = {}
        if offset + 2 > len(tiff):
            return entries
        (count,) = struct.unpack_from(end + "H", tiff, offset)
        for i in range(count):
            pos = offset + 2 + i * 12
            if pos + 12 > len(tiff):
                break
            tag, typ, n, value = struct.unpack_from(end + "HHII", tiff, pos)
            if typ == 2:  # ASCII 문자열
                start = pos + 8 if n <= 4 else value
                raw = tiff[start:start + n].split(b"\0", 1)[0]
                entries[tag] = raw.decode("ascii", "ignore")
            else:
                entries[tag] = value
        return entries

    (ifd0_off,) = struct.unpack_from(end + "I", tiff, 4)
    ifd0 = read_ifd(ifd0_off)
    found = {}
    if isinstance(ifd0.get(TAG_DATETIME), str):
        found[TAG_DATETIME] = ifd0[TAG_DATETIME]
    if isinstance(ifd0.get(TAG_EXIF_IFD), int):
        exif = read_ifd(ifd0[TAG_EXIF_IFD])
        if isinstance(exif.get(TAG_DATETIME_ORIGINAL), str):
            found[TAG_DATETIME_ORIGINAL] = exif[TAG_DATETIME_ORIGINAL]
    return found


def exif_datetime(path: Path):
    """JPEG에서 촬영 시각을 읽는다. 없거나 읽을 수 없으면 None."""
    try:
        data = path.read_bytes()
    except OSError:
        return None
    if data[:2] != b"\xff\xd8":
        return None
    pos = 2
    while pos + 4 <= len(data) and data[pos] == 0xFF:
        marker = data[pos + 1]
        if marker in (0xD9, 0xDA):  # 이미지 끝 / 이미지 데이터 시작
            break
        (length,) = struct.unpack_from(">H", data, pos + 2)
        segment = data[pos + 4:pos + 2 + length]
        if marker == 0xE1 and segment[:6] == b"Exif\0\0":
            try:
                dates = _read_tiff_dates(segment[6:])
            except struct.error:
                return None
            text = dates.get(TAG_DATETIME_ORIGINAL) or dates.get(TAG_DATETIME)
            if text:
                try:
                    return datetime.strptime(text.strip(), "%Y:%m:%d %H:%M:%S")
                except ValueError:
                    return None
            return None
        pos += 2 + length
    return None


# 파일 이름 속 날짜: 20261211, 2026-12-11, 2026_12_11, 2026.12.11
NAME_DATE = re.compile(r"(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?!\d)")


def name_date(path: Path):
    """파일 이름에서 날짜를 찾는다. 없거나 날짜가 아니면 None."""
    name = unicodedata.normalize("NFC", path.stem)
    for m in NAME_DATE.finditer(name):
        try:
            return datetime(int(m[1]), int(m[2]), int(m[3]))
        except ValueError:
            continue
    return None


def taken_at(path: Path):
    """(촬영 시각, 출처) 를 돌려준다. 출처는 'EXIF', '파일명', '수정일' 중 하나."""
    if path.suffix.lower() in EXIF_EXTS:
        dt = exif_datetime(path)
        if dt:
            return dt, "EXIF"
    dt = name_date(path)
    if dt:
        return dt, "파일명"
    return datetime.fromtimestamp(path.stat().st_mtime), "수정일"


def display_width(text: str) -> int:
    """터미널에서 차지하는 칸 수 (한글 등 전각 문자는 2칸)."""
    text = unicodedata.normalize("NFC", text)  # 맥 압축 파일의 분리된 한글(NFD) 대비
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def plan_renames(root: Path):
    """(원본, 새 경로, 촬영 시각, 출처) 목록을 만든다."""
    photos = []
    for item in root.iterdir():
        if item.is_file() and item.suffix.lower() in PHOTO_EXTS:
            dt, source = taken_at(item)
            photos.append((dt, item.name, item, source))
    photos.sort()  # 촬영 시각 → 원래 이름 순

    plan = []
    counter = {}
    for dt, _, item, source in photos:
        day = dt.strftime("%Y%m%d")
        counter[day] = counter.get(day, 0) + 1
        ext = item.suffix.lower()
        ext = EXT_ALIAS.get(ext, ext)
        new = root / f"{day}_{counter[day]:03d}{ext}"
        plan.append((item, new, dt, source))
    return plan


def apply_renames(plan):
    """이름이 서로 겹쳐도 안전하도록 임시 이름을 거쳐 두 단계로 바꾼다."""
    sources = {src for src, _, _, _ in plan}
    for _, new, _, _ in plan:
        # 사진이 아닌 다른 파일이 그 이름을 쓰고 있으면 덮어쓰지 않고 멈춘다
        if new.exists() and new not in sources:
            sys.exit(f"오류: 이미 같은 이름의 파일이 있습니다 → {new.name}")
    temp = []
    for src, new, _, _ in plan:
        if src == new:
            continue
        tmp = src.with_name(f".rename-{uuid.uuid4().hex}{src.suffix}")
        src.rename(tmp)
        temp.append((tmp, new))
    for tmp, new in temp:
        tmp.rename(new)


def main():
    parser = argparse.ArgumentParser(description="사진 이름을 '촬영일자_순번' 형식으로 바꿉니다.")
    parser.add_argument("folder", nargs="?",
                        default=str(Path(__file__).resolve().parent.parent / "복사 및 백업" / "사진"),
                        help="사진 폴더 (기본: 복사 및 백업/사진)")
    parser.add_argument("--apply", action="store_true",
                        help="실제로 이름을 바꿉니다 (없으면 미리보기만)")
    args = parser.parse_args()

    root = Path(args.folder).expanduser().resolve()
    if not root.is_dir():
        sys.exit(f"오류: 폴더를 찾을 수 없습니다 → {root}")

    plan = plan_renames(root)
    if not plan:
        print("사진 파일이 없습니다.")
        return

    mode = "실제 변경" if args.apply else "미리보기 (아직 아무것도 바꾸지 않음)"
    print(f"[{mode}] {root}\n")
    width = max(display_width(src.name) for src, _, _, _ in plan)
    for src, new, dt, source in plan:
        pad = " " * (width - display_width(src.name))
        same = "  (변경 없음)" if src == new else ""
        print(f"  {src.name}{pad}  →  {new.name}   [{source} {dt:%Y-%m-%d %H:%M}]{same}")

    changed = sum(1 for src, new, _, _ in plan if src != new)
    by_name = sum(1 for *_, source in plan if source == "파일명")
    if by_name:
        print(f"※ {by_name}개는 EXIF가 없어 파일 이름 속 날짜를 썼습니다 (시각은 알 수 없어 그날 맨 앞 순번).")
    fallback = sum(1 for *_, source in plan if source == "수정일")
    print(f"\n사진 {len(plan)}개 중 {changed}개 이름 변경")
    if fallback:
        print(f"※ {fallback}개는 EXIF 촬영일자가 없어 파일 수정일을 썼습니다.")

    if args.apply:
        apply_renames(plan)
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(root / "log.txt", "a", encoding="utf-8") as f:
            f.write(f"[{stamp}] 이름 바꾸기 실행 — {changed}개\n")
            for src, new, dt, source in plan:
                if src != new:
                    f.write(f"  {src.name}  →  {new.name}  ({source} {dt:%Y-%m-%d %H:%M})\n")
            f.write("\n")
        print(f"완료했습니다. 기록을 남겼습니다 → {root / 'log.txt'}")
    else:
        print("실제로 바꾸려면 --apply 를 붙여 다시 실행하세요.")


if __name__ == "__main__":
    main()
