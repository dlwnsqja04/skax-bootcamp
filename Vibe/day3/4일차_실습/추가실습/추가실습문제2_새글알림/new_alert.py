"""공지 목록에서 지난번에 본 글을 빼고 새 글만 골라 alert.md로 알리고, seen 목록을 갱신한다.

사용법:
    python3 new_alert.py                     # 공지샘플/ 폴더의 파일 사용
    python3 new_alert.py --dir 다른폴더

입력 (폴더 안):
- notices_sample.csv : 번호, 제목, 분류, 작성부서, 등록일, 조회수, 링크
- seen_links.txt     : 이미 알린 공지의 링크. 한 줄에 하나. 없으면 처음 실행으로 보고 빈 목록에서 시작.
출력 (같은 폴더):
- alert.md           : 새 공지 요약. 0건이면 '새 공지 없음'.
- seen_links.txt     : 이번에 알린 링크를 덧붙여 갱신.

정리 규칙: 같은 링크는 처음 나온 한 번만 쓰고, 등록일은 YYYY-MM-DD로 맞춘다.
표준 라이브러리만 사용한다.
"""

import argparse
import csv
import os
import re
from collections import Counter
from datetime import datetime

DEFAULT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "공지샘플")


def norm_date(s):
    """'2026-12-01 00:00:00', '2026.12.03', '2026/12/3', '2026년 12월 3일' 등을 YYYY-MM-DD로."""
    m = re.search(r"(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})", s or "")
    if not m:
        return ""
    y, mo, d = map(int, m.groups())
    return f"{y:04d}-{mo:02d}-{d:02d}"


def load_seen(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [l.strip() for l in f if l.strip()]


def load_notices(path):
    """CSV를 읽어 링크 기준으로 중복을 없애고 날짜를 정리한다. (목록, 중복 수, 날짜 오류 수)"""
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    out, seen_here, dup, bad = [], set(), 0, 0
    for r in rows:
        link = (r.get("링크") or "").strip()
        if not link:
            continue
        if link in seen_here:
            dup += 1
            continue
        seen_here.add(link)
        r["링크"] = link
        r["등록일"] = norm_date(r.get("등록일"))
        if not r["등록일"]:
            bad += 1
        out.append(r)
    return out, dup, bad


def write_alert(path, new, total, dup):
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    lines = ["# 새 공지 알림", "", f"- 확인 시각: {now}"]
    if not new:
        lines += [f"- 확인한 공지 {total}건", "", "**새 공지 없음**", ""]
    else:
        new = sorted(new, key=lambda r: (r["등록일"], r["번호"]))
        by_cat = Counter(r["분류"] for r in new)
        lines += [
            f"- 새 공지 **{len(new)}건** (확인한 공지 {total}건, 중복 {dup}건 제외)",
            f"- 기간: {new[0]['등록일']} ~ {new[-1]['등록일']}",
            "- 분류별: " + ", ".join(f"{c} {n}건" for c, n in by_cat.most_common()),
            "",
            "| 등록일 | 분류 | 제목 | 작성부서 | 링크 |",
            "|---|---|---|---|---|",
        ]
        for r in new:
            title = r["제목"].replace("|", "\\|")
            lines.append(f"| {r['등록일'] or '날짜 오류'} | {r['분류']} | {title} | {r['작성부서']} | [{r['번호']}]({r['링크']}) |")
        lines.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def main():
    ap = argparse.ArgumentParser(description="새 공지만 골라 alert.md 만들기")
    ap.add_argument("--dir", default=DEFAULT_DIR, help="입력·출력 폴더 (기본: 공지샘플/)")
    d = ap.parse_args().dir
    csv_path = os.path.join(d, "notices_sample.csv")
    seen_path = os.path.join(d, "seen_links.txt")
    alert_path = os.path.join(d, "alert.md")

    seen = load_seen(seen_path)
    notices, dup, bad = load_notices(csv_path)
    seen_set = set(seen)
    new = [r for r in notices if r["링크"] not in seen_set]

    write_alert(alert_path, new, len(notices), dup)
    # alert.md를 쓴 뒤에 seen을 갱신한다(알림을 못 만들었는데 본 것으로 처리되지 않도록)
    if new:
        with open(seen_path, "w", encoding="utf-8") as f:
            f.write("\n".join(seen + [r["링크"] for r in new]) + "\n")

    print(f"공지 {len(notices)}건 (중복 {dup}건 제외) · 이미 본 글 {len(seen)}건")
    if bad:
        print(f"  날짜를 읽지 못한 공지 {bad}건")
    print(f"  새 공지 {len(new)}건 → {os.path.relpath(alert_path)}" if new else "  새 공지 없음")
    if new:
        print(f"  seen_links.txt 갱신: {len(seen)} → {len(seen) + len(new)}건")


if __name__ == "__main__":
    main()
