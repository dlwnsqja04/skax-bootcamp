"""다운로드 폴더를 확장자별 하위 폴더로 정리하는 스크립트.

정리 규칙
| 폴더      | 확장자                                                    |
|-----------|-----------------------------------------------------------|
| Images    | jpg jpeg png gif bmp webp svg heic                        |
| Documents | pdf doc docx hwp hwpx txt md xls xlsx csv ppt pptx        |
| Archives  | zip rar 7z tar gz tgz tar.gz                              |
| Videos    | mp4 mov avi mkv webm                                      |
| Music     | mp3 wav m4a flac aac                                      |
| Code      | py js html css java c cpp json                            |
| Others    | 위에 없는 확장자, 확장자 없는 파일                        |
| (그대로)  | 설치 파일 dmg pkg exe msi apk → 옮기지 않음               |

- 하위 폴더, 시스템 파일(.DS_Store 등), log.txt 는 건드리지 않는다.
- 덮어쓰기 금지: 같은 이름이 있으면 '이름 (1).확장자' 로 바꿔서 옮긴다.
- 실제로 옮기면 정리한 폴더 안 log.txt 에 기록을 덧붙인다.
- 기본은 미리보기(아무것도 옮기지 않음)이고, --apply 를 붙여야 실제로 옮긴다.

사용법:
    python3 scripts/organize.py                      # sample_downloads 미리보기
    python3 scripts/organize.py --apply              # sample_downloads 실제 정리
    python3 scripts/organize.py 경로 [--apply]        # 다른 폴더
"""

import argparse
import shutil
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

RULES = {
    "Images": {".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp", ".svg", ".heic"},
    "Documents": {".pdf", ".doc", ".docx", ".hwp", ".hwpx", ".txt", ".md",
                  ".xls", ".xlsx", ".csv", ".ppt", ".pptx"},
    "Archives": {".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".tar.gz"},
    "Videos": {".mp4", ".mov", ".avi", ".mkv", ".webm"},
    "Music": {".mp3", ".wav", ".m4a", ".flac", ".aac"},
    "Code": {".py", ".js", ".html", ".css", ".java", ".c", ".cpp", ".json"},
}
OTHERS = "Others"
# 설치 파일은 정리하지 않고 그대로 둔다
INSTALLER_EXTS = {".dmg", ".pkg", ".exe", ".msi", ".apk"}
LOG_NAME = "log.txt"
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini", LOG_NAME}


def extensions_of(path: Path):
    """'.tar.gz' 같은 이중 확장자를 먼저, 그다음 마지막 확장자를 돌려준다."""
    suffixes = [s.lower() for s in path.suffixes]
    result = []
    if len(suffixes) >= 2:
        result.append("".join(suffixes[-2:]))
    if suffixes:
        result.append(suffixes[-1])
    return result


def category_of(path: Path):
    """들어갈 폴더 이름을 돌려준다. 설치 파일이면 None (그대로 둠)."""
    exts = extensions_of(path)
    if any(ext in INSTALLER_EXTS for ext in exts):
        return None
    for ext in exts:
        for folder, folder_exts in RULES.items():
            if ext in folder_exts:
                return folder
    return OTHERS


def unique_target(target: Path, taken: set) -> Path:
    """덮어쓰기 금지: 같은 이름이 있으면 '이름 (1).확장자' 식으로 바꾼다."""
    if not target.exists() and target not in taken:
        return target
    stem, suffix = target.stem, target.suffix
    n = 1
    while True:
        candidate = target.with_name(f"{stem} ({n}){suffix}")
        if not candidate.exists() and candidate not in taken:
            return candidate
        n += 1


def display_width(text: str) -> int:
    """터미널에서 차지하는 칸 수 (한글 등 전각 문자는 2칸)."""
    text = unicodedata.normalize("NFC", text)  # 맥 압축 파일의 분리된 한글(NFD) 대비
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def plan_moves(root: Path):
    """(원본, 목적지) 목록을 만든다. 목적지가 None 이면 그대로 둔다."""
    plan = []
    taken = set()
    for item in sorted(root.iterdir(), key=lambda p: p.name):
        if not item.is_file() or item.name in SKIP_NAMES:
            continue
        folder = category_of(item)
        if folder is None:
            plan.append((item, None))
            continue
        target = unique_target(root / folder / item.name, taken)
        taken.add(target)
        plan.append((item, target))
    return plan


def main():
    parser = argparse.ArgumentParser(description="폴더 안 파일을 확장자별로 정리합니다.")
    parser.add_argument("folder", nargs="?",
                        default=str(Path(__file__).resolve().parent.parent / "복사 및 백업" / "sample_downloads"),
                        help="정리할 폴더 (기본: 복사 및 백업/sample_downloads)")
    parser.add_argument("--apply", action="store_true",
                        help="실제로 파일을 옮깁니다 (없으면 미리보기만)")
    args = parser.parse_args()

    root = Path(args.folder).expanduser().resolve()
    if not root.is_dir():
        sys.exit(f"오류: 폴더를 찾을 수 없습니다 → {root}")

    plan = plan_moves(root)
    if not plan:
        print("정리할 파일이 없습니다.")
        return

    mode = "실제 이동" if args.apply else "미리보기 (아직 아무것도 옮기지 않음)"
    print(f"[{mode}] {root}\n")
    width = max(display_width(src.name) for src, _ in plan)
    log_lines = []
    for src, dst in plan:
        pad = " " * (width - display_width(src.name))
        if dst is None:
            print(f"  {src.name}{pad}  →  (그대로 둠: 설치 파일)")
            log_lines.append(f"그대로 둠  {src.name}  (설치 파일)")
            continue
        rel = dst.relative_to(root)
        renamed = dst.name != src.name
        note = "   ※ 같은 이름이 있어 이름 변경" if renamed else ""
        print(f"  {src.name}{pad}  →  {rel}{note}")
        if args.apply:
            dst.parent.mkdir(exist_ok=True)
            shutil.move(str(src), str(dst))
        log_lines.append(f"이동  {src.name}  →  {rel}" + ("  (이름 변경)" if renamed else ""))

    counts = {}
    kept = 0
    for _, dst in plan:
        if dst is None:
            kept += 1
        else:
            counts[dst.parent.name] = counts.get(dst.parent.name, 0) + 1
    summary = ", ".join(f"{k} {v}개" for k, v in sorted(counts.items()))
    moved = sum(counts.values())
    print(f"\n이동 {moved}개: {summary}")
    if kept:
        print(f"그대로 둠 {kept}개 (설치 파일)")

    if args.apply:
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(root / LOG_NAME, "a", encoding="utf-8") as f:
            f.write(f"[{stamp}] 정리 실행 — 이동 {moved}개, 그대로 둠 {kept}개\n")
            for line in log_lines:
                f.write(f"  {line}\n")
            f.write("\n")
        print(f"기록을 남겼습니다 → {root / LOG_NAME}")
    else:
        print("실제로 옮기려면 --apply 를 붙여 다시 실행하세요.")


if __name__ == "__main__":
    main()
