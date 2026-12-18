"""steam_news.csv로 최근 반년 Steam 뉴스 리포트 steam_report.html을 만든다.

구성은 report.py와 같다: 핵심 숫자 3개, 요일별 뉴스 수 선 그래프, 키워드별 막대 그래프, 상세 표,
맨 아래 생성 시각과 출처. 색·차트·인쇄(A4 세로) 설정은 report.py의 것을 그대로 쓴다.
PDF는 Chrome으로 따로 뽑는다(사용법은 맨 아래 출력 참고).
"""

import csv
import os
import sys
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
# 수집 스크립트(steam_collect.py)와 데이터는 실습문제1_웹데이터수집 폴더에 있다
DATA_DIR = os.path.join(HERE, "..", "실습문제1_웹데이터수집")
sys.path.insert(0, DATA_DIR)
from report import CSS, JS, WEEKDAYS, W, H, PAD_L, PAD_R, PAD_T, PAD_B, bar_chart, esc, grid, y_ticks
from steam_collect import KEYWORDS, NEWS_URL

SRC = os.path.join(DATA_DIR, "steam_news.csv")
OUT = os.path.join(HERE, "steam_report.html")
KW = list(KEYWORDS)


def load(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["d"] = datetime.strptime(r["날짜"], "%Y/%m/%d").date()
        r["kws"] = [k for k in r["키워드"].split("|") if k]
    return rows


def weekday_line_chart(counts):
    """기간 전체를 요일(월~일)별로 합친 뉴스 수."""
    top, ticks = y_ticks(max(counts))
    iw, ih = W - PAD_L - PAD_R, H - PAD_T - PAD_B
    xs = [PAD_L + iw * (i + 0.5) / 7 for i in range(7)]
    ys = [PAD_T + ih - ih * c / top for c in counts]
    parts = [grid(top, ticks),
             '<polyline class="line" points="' + " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys)) + '"/>']
    for i in range(7):
        parts.append(f'<text class="tick" x="{xs[i]:.1f}" y="{H - 12}" text-anchor="middle">{WEEKDAYS[i]}</text>')
        parts.append(f'<circle class="dot" cx="{xs[i]:.1f}" cy="{ys[i]:.1f}" r="4.5"/>')
        parts.append(f'<rect class="hit" x="{xs[i] - iw / 14:.1f}" y="{PAD_T}" width="{iw / 7:.1f}" height="{ih}" '
                     f'data-tip="{esc(f"{WEEKDAYS[i]}요일 · {counts[i]}건")}"/>')
    return (f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="요일별 뉴스 수 선 그래프">'
            + "".join(parts) + "</svg>")


def build(rows, collected, created):
    rows = sorted(rows, key=lambda r: (r["d"], r["제목"]), reverse=True)
    total = len(rows)
    counts = [sum(1 for r in rows if r["d"].weekday() == i) for i in range(7)]
    kw_counts = [sum(1 for r in rows if k in r["kws"]) for k in KW]
    kw_total = sum(1 for r in rows if r["kws"])
    busiest = max(range(7), key=lambda i: counts[i]) if total else None

    if rows:
        start, end = rows[-1]["d"], rows[0]["d"]
        period = f"{start:%Y.%m.%d} ~ {end:%Y.%m.%d}"
    else:
        period = "기간 내 뉴스 없음"

    stats = [
        ("최근 반년 뉴스", total, "건", "아래 상세 표의 행 수와 같습니다"),
        ("키워드 포함 뉴스", kw_total, "건", f"키워드 {len(KW)}개 중 하나 이상"),
        ("가장 많은 요일",
         f"{WEEKDAYS[busiest]}요일" if busiest is not None else "—",
         f" {counts[busiest]}건" if busiest is not None else "", "반년 동안 요일별로 합친 수"),
    ]
    stat_html = "".join(
        f'<div class="card stat"><div class="label">{esc(l)}</div>'
        f'<div class="num" data-stat="{i}">{esc(v)}<small>{esc(u)}</small></div>'
        f'<div class="hint">{esc(h)}</div></div>'
        for i, (l, v, u, h) in enumerate(stats))

    kw_help = " · ".join(f"{k}({p.replace('|', ', ')})" for k, p in KEYWORDS.items()).replace("?", "").replace("championships", "championship")

    if rows:
        body = "".join(
            f'<tr><td class="date">{r["d"]:%Y/%m/%d}({WEEKDAYS[r["d"].weekday()]})</td>'
            f'<td><a href="{esc(r["링크"])}" target="_blank" rel="noopener">{esc(r["제목"])}</a></td>'
            f'<td>{"".join(f"<span class=chip>{esc(k)}</span>" for k in r["kws"]) or "—"}</td></tr>'
            for r in rows)
    else:
        body = '<tr><td class="empty" colspan="3">기간 내 뉴스가 없습니다.</td></tr>'

    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Le Mans Ultimate Steam 뉴스 리포트 · 최근 반년</title>
<style>{CSS}
td.date,td:last-child{{white-space:nowrap}}</style>
</head>
<body>
<div class="viz-root"><div class="wrap">
  <h1>Le Mans Ultimate Steam 뉴스 리포트 (최근 반년)</h1>
  <p class="sub">Steam 뉴스 허브 · {esc(period)} · 날짜는 한국 시간 기준</p>

  <section class="stats">{stat_html}</section>

  <section class="charts">
    <div class="card"><h2>요일별 뉴스 수</h2>{weekday_line_chart(counts)}
      <p class="note">반년 동안 올라온 뉴스를 요일별로 합쳤습니다.</p></div>
    <div class="card"><h2>키워드별 뉴스 수</h2>{bar_chart(KW, kw_counts)}
      <p class="note">한 뉴스에 키워드가 여러 개면 각각 셉니다.</p></div>
  </section>

  <section class="card table-card">
    <h2>상세 목록 <span class="pin" id="row-count">{total}건</span></h2>
    <table>
      <thead><tr><th>등록일</th><th>제목</th><th>키워드</th></tr></thead>
      <tbody>{body}</tbody>
    </table>
  </section>

  <footer>
    생성 시각: {esc(created)}<br>
    출처: Steam 뉴스 허브 · Le Mans Ultimate <a href="{esc(NEWS_URL)}" target="_blank" rel="noopener">{esc(NEWS_URL)}</a>
    · steam_collect.py로 수집한 {esc(os.path.basename(SRC))} (수집 {esc(collected)})<br>
    키워드 기준(제목의 영어 단어): {esc(kw_help)}
  </footer>
</div></div>
<div id="tip" role="tooltip"></div>
<script>{JS}</script>
</body>
</html>
""", total, kw_total, counts, kw_counts


def main():
    rows = load(SRC)
    collected = datetime.fromtimestamp(os.path.getmtime(SRC)).strftime("%Y-%m-%d %H:%M")
    created = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    page, total, kw_total, counts, kw_counts = build(rows, collected, created)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"{os.path.basename(OUT)} 생성 · 뉴스 {total}건 · 키워드 포함 {kw_total}건")
    print("  요일별: " + ", ".join(f"{w} {c}" for w, c in zip(WEEKDAYS, counts)))
    print("  키워드별: " + ", ".join(f"{k} {c}" for k, c in zip(KW, kw_counts)))


if __name__ == "__main__":
    main()
