"""notices.csv로 이번 주(월~일) 공지 리포트 report.html을 만든다.

사용법:
    python3 report.py                  # 오늘이 속한 주
    python3 report.py --date 2026-11-18  # 그 날짜가 속한 주

구성: 핵심 숫자 3개, 요일별 공지 수 선 그래프, 키워드별 막대 그래프, 상세 표(제목 검색창, 장학·취업·마감 버튼).
그래프는 인라인 SVG라 인터넷 없이 브라우저로 바로 열린다. 표준 라이브러리만 사용한다.

리포트를 만든 뒤 .env의 DISCORD_WEBHOOK_URL로 '주간 리포트 완료, 새 공지 N건'을 보낸다(notify.py).
주소가 없거나 전송에 실패해도 리포트는 그대로 남는다.
"""

import argparse
import csv
import html
import os
import sys
from datetime import date, datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
# 알림 모듈(notify.py)은 실습문제4_알림과예약실행 폴더에 있다
sys.path.insert(0, os.path.join(HERE, "..", "실습문제4_알림과예약실행"))
from notify import log_run, send_discord  # noqa: E402

SRC = os.path.join(HERE, "..", "실습문제1_웹데이터수집", "notices.csv")  # collect.py가 만든 데이터
SOURCE_URL = "https://www.cu.ac.kr/plaza/notice/lesson"
OUT = os.path.join(HERE, "report.html")
KEYWORDS = ["장학", "취업", "마감"]
WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]


def esc(s):
    return html.escape(str(s), quote=True)


def load(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["d"] = datetime.strptime(r["날짜"], "%Y/%m/%d").date()
        r["kws"] = [k for k in KEYWORDS if k in r["제목"]]
    return rows


# ---------- 그래프 (SVG) ----------

W, H = 520, 240
PAD_L, PAD_R, PAD_T, PAD_B = 36, 16, 16, 36


def y_ticks(max_v):
    """0부터 시작하는 정수 눈금. 값이 모두 0이어도 축이 서도록 최소 1."""
    top = max(1, max_v)
    step = max(1, -(-top // 4))
    top = -(-top // step) * step
    return top, list(range(0, top + 1, step))


def grid(top, ticks):
    ih = H - PAD_T - PAD_B
    out = []
    for t in ticks:
        y = PAD_T + ih - ih * t / top
        out.append(f'<line class="grid" x1="{PAD_L}" x2="{W - PAD_R}" y1="{y:.1f}" y2="{y:.1f}"/>'
                   f'<text class="tick" x="{PAD_L - 8}" y="{y + 4:.1f}" text-anchor="end">{t}</text>')
    return "".join(out)


def line_chart(days, counts, today):
    """요일별 공지 수. 오늘 이후(아직 오지 않은 날)는 선을 긋지 않는다."""
    top, ticks = y_ticks(max(counts))
    iw, ih = W - PAD_L - PAD_R, H - PAD_T - PAD_B
    xs = [PAD_L + iw * (i + 0.5) / 7 for i in range(7)]
    ys = [PAD_T + ih - ih * c / top for c in counts]
    past = [i for i, d in enumerate(days) if d <= today]

    parts = [grid(top, ticks)]
    if past:
        pts = " ".join(f"{xs[i]:.1f},{ys[i]:.1f}" for i in past)
        parts.append(f'<polyline class="line" points="{pts}"/>')
    for i, d in enumerate(days):
        label = f"{WEEKDAYS[i]} {d.month}/{d.day}"
        future = d > today
        parts.append(f'<text class="tick{" muted" if future else ""}" x="{xs[i]:.1f}" y="{H - 12}" '
                     f'text-anchor="middle">{esc(label)}</text>')
        if not future:
            tip = f"{d.month}/{d.day}({WEEKDAYS[i]}) · {counts[i]}건"
            parts.append(f'<circle class="dot" cx="{xs[i]:.1f}" cy="{ys[i]:.1f}" r="4.5"/>')
            # 마커보다 큰 투명 히트 영역(세로 띠)
            parts.append(f'<rect class="hit" x="{xs[i] - iw / 14:.1f}" y="{PAD_T}" width="{iw / 7:.1f}" '
                         f'height="{ih}" data-tip="{esc(tip)}"/>')
    return (f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="요일별 공지 수 선 그래프">'
            + "".join(parts) + "</svg>")


def bar_chart(labels, counts):
    top, ticks = y_ticks(max(counts))
    iw, ih = W - PAD_L - PAD_R, H - PAD_T - PAD_B
    n = len(labels)
    slot = iw / n
    bw = min(56, slot * 0.5)
    base = PAD_T + ih
    parts = [grid(top, ticks)]
    for i, (lab, c) in enumerate(zip(labels, counts)):
        cx = PAD_L + slot * (i + 0.5)
        h = ih * c / top
        if c > 0:
            # 위쪽만 둥근 막대(기준선 쪽은 각지게)
            r = min(4, h, bw / 2)
            x0, x1, y0 = cx - bw / 2, cx + bw / 2, base - h
            d = (f"M{x0:.1f},{base:.1f} V{y0 + r:.1f} Q{x0:.1f},{y0:.1f} {x0 + r:.1f},{y0:.1f} "
                 f"H{x1 - r:.1f} Q{x1:.1f},{y0:.1f} {x1:.1f},{y0 + r:.1f} V{base:.1f} Z")
            parts.append(f'<path class="bar" d="{d}"/>')
        parts.append(f'<text class="val" x="{cx:.1f}" y="{base - h - 6:.1f}" text-anchor="middle">{c}건</text>')
        parts.append(f'<text class="tick" x="{cx:.1f}" y="{H - 12}" text-anchor="middle">{esc(lab)}</text>')
        parts.append(f'<rect class="hit" x="{cx - slot / 2:.1f}" y="{PAD_T}" width="{slot:.1f}" height="{ih}" '
                     f'data-tip="{esc(f"{lab} · {c}건")}"/>')
    parts.append(f'<line class="axis" x1="{PAD_L}" x2="{W - PAD_R}" y1="{base}" y2="{base}"/>')
    return (f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="키워드별 공지 수 막대 그래프">'
            + "".join(parts) + "</svg>")


# ---------- 페이지 ----------

CSS = """
/* 색: 루트 CLAUDE.md의 팔레트(scientific-calculator.html과 같은 값, light-dark()로 다크 모드 대응) */
:root{color-scheme:light dark;--bg:light-dark(#eef2ff,#0a0d18);--ink:light-dark(#0b0b0f,#eef0f8);
  --card:light-dark(#fff,#141a2e);--op:light-dark(#dfe6ff,#1e2c66);--mut:light-dark(#5a6178,#9aa3c0);
  --line:light-dark(#d6ddf5,#232c4d);--grid:light-dark(#edf0f8,#1b2238);--axis:light-dark(#8a92ab,#5d6788);
  --s1:light-dark(#257de0,#338ced)}
*{box-sizing:border-box}
body{margin:0;font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif}
.viz-root{background:var(--bg);color:var(--ink);min-height:100vh;padding:32px 20px}
.wrap{max-width:1080px;margin:0 auto}
h1{font-size:24px;margin:0 0 4px}
.sub{color:var(--mut);font-size:14px;margin:0 0 24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:16px}
.stat .label{color:var(--mut);font-size:14px}
.stat .num{font-size:40px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums}
.stat .num small{font-size:18px;font-weight:500;margin-left:2px}
.stat .hint{color:var(--mut);font-size:13px;margin-top:4px}
.charts{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px}
h2{font-size:16px;margin:0 0 12px}
svg{width:100%;height:auto;display:block;overflow:visible}
.grid{stroke:var(--grid);stroke-width:1}
.axis{stroke:var(--axis);stroke-width:1}
.tick{fill:var(--mut);font-size:12px}
.tick.muted{opacity:.45}
.val{fill:var(--ink);font-size:12px;font-weight:600}
.line{fill:none;stroke:var(--s1);stroke-width:2;stroke-linejoin:round}
.dot{fill:var(--s1);stroke:var(--card);stroke-width:2}
.bar{fill:var(--s1)}
.hit{fill:transparent;cursor:default}
.hit:hover{fill:var(--ink);fill-opacity:.05}
.note{color:var(--mut);font-size:12px;margin:8px 0 0}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:600;font-size:13px}
td.date{white-space:nowrap;font-variant-numeric:tabular-nums}
td a{color:var(--ink);text-decoration:none}
td a:hover{text-decoration:underline}
.chip{display:inline-block;background:var(--op);border-radius:999px;padding:1px 8px;font-size:12px;margin-right:4px}
.pin{color:var(--mut);font-size:12px}
.empty{color:var(--mut);text-align:center;padding:24px}
/* 상세 표 위 검색창·키워드 버튼 */
.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}
.tools input{flex:1 1 220px;min-width:0;font:inherit;font-size:14px;color:var(--ink);background:var(--card);
  border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.tools input:focus{outline:2px solid var(--s1);outline-offset:1px}
.tools button{font:inherit;font-size:13px;color:var(--ink);background:var(--card);border:1px solid var(--line);
  border-radius:999px;padding:6px 12px;cursor:pointer}
.tools button[aria-pressed="true"]{background:var(--s1);border-color:var(--s1);color:#fff}
#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--card);
  font-size:13px;padding:6px 10px;border-radius:6px;display:none;white-space:nowrap;z-index:10}
footer{color:var(--mut);font-size:13px;margin-top:24px;padding-top:16px;border-top:1px solid var(--line);line-height:1.7}
footer a{color:var(--mut)}
@media screen and (max-width:760px){.stats,.charts{grid-template-columns:1fr}}
/* 인쇄·PDF: A4 세로, 밝은 색 고정, 카드(차트)가 페이지 경계에서 잘리지 않게 */
@page{size:A4 portrait;margin:14mm 12mm}
@media print{
  :root{color-scheme:light}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .viz-root{background:#fff;min-height:0;padding:0}
  .card{break-inside:avoid;page-break-inside:avoid}
  .card.table-card{break-inside:auto;page-break-inside:auto;-webkit-box-decoration-break:clone;box-decoration-break:clone} /* 표는 행 단위로만 나누고, 페이지마다 테두리를 닫음 */
  .stats,.charts{break-inside:avoid;page-break-inside:avoid}
  h2{break-after:avoid;page-break-after:avoid}
  tr{break-inside:avoid;page-break-inside:avoid}
  thead{display:table-header-group}
  footer{break-inside:avoid;page-break-inside:avoid}
  #tip{display:none!important}
  .hit:hover{fill:transparent}
  .tools{display:none!important} /* 검색창·키워드 버튼은 종이에서 쓸 수 없으므로 숨김 */
  td a{text-decoration:none}
}
"""

JS = """
const tip=document.getElementById('tip');
document.querySelectorAll('[data-tip]').forEach(el=>{
  el.addEventListener('mousemove',e=>{tip.textContent=el.dataset.tip;tip.style.display='block';
    tip.style.left=(e.clientX+12)+'px';tip.style.top=(e.clientY-32)+'px';});
  el.addEventListener('mouseleave',()=>{tip.style.display='none';});
});
// 상세 표 검색·키워드 필터 (검색창이 없는 페이지에서는 아무것도 하지 않음)
const q=document.getElementById('q');
if(q){
  const rows=[...document.querySelectorAll('tr.row')];
  const kwBtns=[...document.querySelectorAll('.tools button[data-kw]')];
  const rowCount=document.getElementById('row-count');
  const noMatch=document.getElementById('no-match');
  let kw='전체';
  const apply=()=>{
    const term=q.value.trim().toLowerCase();
    let shown=0;
    rows.forEach(tr=>{
      const okText=!term||tr.dataset.title.toLowerCase().includes(term);
      const okKw=kw==='전체'||tr.dataset.kws.split('|').includes(kw);
      tr.hidden=!(okText&&okKw);
      if(!tr.hidden)shown++;
    });
    kwBtns.forEach(b=>b.setAttribute('aria-pressed',b.dataset.kw===kw));
    const filtered=term||kw!=='전체';
    rowCount.textContent=filtered?`${shown} / ${rows.length}건`:`${rows.length}건`;
    if(noMatch)noMatch.hidden=!(filtered&&shown===0);
  };
  q.addEventListener('input',apply);
  kwBtns.forEach(b=>b.addEventListener('click',()=>{kw=b.dataset.kw;apply();}));
  apply();
}
"""


def build(rows, base, generated, created):
    monday = base - timedelta(days=base.weekday())
    days = [monday + timedelta(days=i) for i in range(7)]
    week = sorted((r for r in rows if monday <= r["d"] <= days[-1]),
                  key=lambda r: (r["d"], r["제목"]), reverse=True)

    counts = [sum(1 for r in week if r["d"] == d) for d in days]
    kw_counts = [sum(1 for r in week if k in r["kws"]) for k in KEYWORDS]

    total = len(week)
    kw_total = sum(1 for r in week if r["kws"])
    busiest = max(range(7), key=lambda i: counts[i]) if total else None

    period = f"{monday:%Y.%m.%d}(월) ~ {days[-1]:%Y.%m.%d}(일)"
    stats = [
        ("이번 주 공지", total, "건", "아래 상세 표의 행 수와 같습니다"),
        ("키워드 포함 공지", kw_total, "건", " · ".join(KEYWORDS) + " 중 하나 이상"),
        ("가장 많은 요일",
         f"{WEEKDAYS[busiest]}요일" if busiest is not None else "—",
         f" {counts[busiest]}건" if busiest is not None else "",
         f"{days[busiest].month}/{days[busiest].day}" if busiest is not None else "이번 주 공지 없음"),
    ]
    stat_html = "".join(
        f'<div class="card stat"><div class="label">{esc(l)}</div>'
        f'<div class="num" data-stat="{i}">{esc(v)}<small>{esc(u)}</small></div>'
        f'<div class="hint">{esc(h)}</div></div>'
        for i, (l, v, u, h) in enumerate(stats))

    if week:
        body = "".join(
            f'<tr class="row" data-title="{esc(r["제목"])}" data-kws="{esc("|".join(r["kws"]))}">'
            f'<td class="date">{r["d"].month}/{r["d"].day}({WEEKDAYS[r["d"].weekday()]})</td>'
            f'<td><a href="{esc(r["링크"])}" target="_blank" rel="noopener">{esc(r["제목"])}</a>'
            f'{" <span class=pin>· 상단 고정</span>" if r["구분"] == "공지" else ""}</td>'
            f'<td>{"".join(f"<span class=chip>{esc(k)}</span>" for k in r["kws"]) or "—"}</td></tr>'
            for r in week)
        body += '<tr id="no-match" hidden><td class="empty" colspan="3">검색 조건에 맞는 공지가 없습니다.</td></tr>'
    else:
        body = '<tr><td class="empty" colspan="3">이번 주에 등록된 공지가 없습니다.</td></tr>'

    # 검색창과 키워드 버튼 (공지가 있을 때만)
    tools = ('<div class="tools" role="search">'
             '<input type="search" id="q" placeholder="제목 검색" aria-label="제목 검색">'
             + "".join(f'<button type="button" data-kw="{esc(k)}" aria-pressed="false">{esc(k)}</button>'
                       for k in ["전체"] + KEYWORDS)
             + '</div>') if week else ""

    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>이번 주 학사공지 리포트 · {esc(period)}</title>
<style>{CSS}</style>
</head>
<body>
<div class="viz-root"><div class="wrap">
  <h1>이번 주 학사공지 리포트</h1>
  <p class="sub">대구가톨릭대학교 학사공지(수업/학적) · {esc(period)}</p>

  <section class="stats">{stat_html}</section>

  <section class="charts">
    <div class="card"><h2>요일별 공지 수</h2>{line_chart(days, counts, date.today() if base == date.today() else days[-1])}
      <p class="note">오늘 이후 요일은 아직 지나지 않아 비워 두었습니다.</p></div>
    <div class="card"><h2>키워드별 공지 수</h2>{bar_chart(KEYWORDS, kw_counts)}
      <p class="note">한 공지에 키워드가 여러 개면 각각 셉니다.</p></div>
  </section>

  <section class="card table-card">
    <h2>상세 목록 <span class="pin" id="row-count">{total}건</span></h2>
    {tools}
    <table>
      <thead><tr><th>등록일</th><th>제목</th><th>키워드</th></tr></thead>
      <tbody>{body}</tbody>
    </table>
  </section>

  <footer>
    생성 시각: {esc(created)}<br>
    출처: 대구가톨릭대학교 학사공지(수업/학적) <a href="{esc(SOURCE_URL)}" target="_blank" rel="noopener">{esc(SOURCE_URL)}</a>
    · 목록 첫 페이지를 collect.py로 수집한 {esc(os.path.basename(SRC))} (수집 {esc(generated)})
  </footer>
</div></div>
<div id="tip" role="tooltip"></div>
<script>{JS}</script>
</body>
</html>
""", total, kw_total, counts, kw_counts


def main():
    ap = argparse.ArgumentParser(description="이번 주 공지 리포트 생성")
    ap.add_argument("--date", help="기준 날짜 YYYY-MM-DD (기본: 오늘)")
    args = ap.parse_args()
    base = datetime.strptime(args.date, "%Y-%m-%d").date() if args.date else date.today()

    rows = load(SRC)
    generated = datetime.fromtimestamp(os.path.getmtime(SRC)).strftime("%Y-%m-%d %H:%M")
    page, total, kw_total, counts, kw_counts = build(rows, base, generated, datetime.now().strftime("%Y-%m-%d %H:%M:%S"))

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(page)

    print(f"{os.path.basename(OUT)} 생성 (기준일 {base}, 주 {base - timedelta(days=base.weekday())} ~)")
    print(f"  이번 주 공지 {total}건 · 키워드 포함 {kw_total}건")
    print("  요일별: " + ", ".join(f"{w} {c}" for w, c in zip(WEEKDAYS, counts)))
    print("  키워드별: " + ", ".join(f"{k} {c}" for k, c in zip(KEYWORDS, kw_counts)))
    log_run("report.py", "성공", f"이번 주 공지 {total}건")
    send_discord(f"주간 리포트 완료, 새 공지 {total}건")


if __name__ == "__main__":
    main()
