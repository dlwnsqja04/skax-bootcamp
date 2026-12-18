"""학사공지 목록에서 최근 공지 5개를 골라 상세 페이지까지 읽고, 대상·기한을 한 줄로 요약해
notices_detail.csv(제목, 날짜, 링크, 한 줄 요약)로 저장한다.

상세 페이지 구조 (div.board_view):
- div.view_info > h6        : 전체 제목, 그 아래 span에 작성일·작성자·조회수
- div.view_content          : 본문. 이 게시판은 본문이 이미지 한 장인 경우가 많다.
- ul.attach > li > a        : 첨부파일 (/bbs/nfupload_down.php?...). 실제 글은 대개 여기 PDF/HWPX에 있다.

그래서 본문 글자가 거의 없으면 첫 번째 PDF/HWPX 첨부를 받아 글자를 뽑는다.
요약은 규칙 기반이다: '지원자격/대상' 줄과 '신청기간/기한/마감' 줄을 찾아 한 줄로 잇는다.

요청 규칙: robots.txt 확인, 공지는 최대 5개, 요청 사이 1.5초 대기.
PDF 글자 추출에는 pypdf가 필요하다(없으면 PDF 첨부는 건너뛴다). 나머지는 표준 라이브러리.
"""

import csv
import io
import os
import re
import sys
import time
import urllib.request
import urllib.robotparser
import zipfile
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urljoin

HERE = os.path.dirname(os.path.abspath(__file__))
# 목록 파서·요청 함수는 실습문제1의 collect.py를 그대로 쓴다
sys.path.insert(0, os.path.join(HERE, "..", "..", "실습", "실습문제1_웹데이터수집"))
from collect import BASE, DELAY, LIST_URL, SSL_CTX, USER_AGENT, NoticeParser, fetch

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

LIMIT = 5                 # 상세 페이지를 읽을 공지 수
OUT = os.path.join(HERE, "notices_detail.csv")
MIN_BODY = 30             # 본문 글자가 이보다 적으면 첨부에서 읽는다
FIELD_MAX = 60            # 요약에서 대상·기한 한 항목의 최대 글자 수

TARGET_KEYS = r"지원\s*자격|신청\s*자격|신청\s*대상|지원\s*대상|적용\s*대상|대\s*상|자\s*격"
DUE_KEYS = r"신청\s*기간|접수\s*기간|제출\s*기간|신청\s*기한|제출\s*기한|기\s*간|기\s*한|마\s*감|일\s*정"


def fetch_bytes(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as res:
        return res.read()


class ViewParser(HTMLParser):
    """상세 페이지에서 제목(h6), 본문 글자(view_content), 첨부 링크(ul.attach)를 뽑는다."""

    def __init__(self):
        super().__init__()
        self.depth = 0          # view_content 안에서의 div 깊이
        self.in_h6 = False
        self.in_attach = False
        self.cur_file = None
        self.title, self.body, self.files = [], [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get("class") or ""
        if tag == "h6":
            self.in_h6 = True
        elif tag == "div" and (self.depth or "view_content" in cls):
            self.depth += 1
        elif tag == "ul" and "attach" in cls:
            self.in_attach = True
        elif self.in_attach and tag == "a" and "nfupload_down" in a.get("href", ""):
            self.cur_file = {"url": urljoin(BASE, a["href"]), "name": []}
        elif self.depth and tag in ("p", "br", "li", "tr"):
            self.body.append("\n")

    def handle_endtag(self, tag):
        if tag == "h6":
            self.in_h6 = False
        elif tag == "div" and self.depth:
            self.depth -= 1
        elif tag == "ul":
            self.in_attach = False
        elif tag == "a" and self.cur_file:
            self.cur_file["name"] = " ".join("".join(self.cur_file["name"]).split())
            self.files.append(self.cur_file)
            self.cur_file = None

    def handle_data(self, data):
        if self.in_h6:
            self.title.append(data)
        elif self.depth:
            self.body.append(data)
        elif self.cur_file:
            self.cur_file["name"].append(data)


def pdf_text(data):
    if PdfReader is None:
        return ""
    reader = PdfReader(io.BytesIO(data))
    return "\n".join(p.extract_text() or "" for p in reader.pages[:3])


def hwpx_text(data):
    """HWPX는 ZIP 안의 Contents/section*.xml에 글자가 들어 있다. <hp:t> 내용을 모은다."""
    out = []
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in sorted(n for n in z.namelist() if re.match(r"Contents/section\d+\.xml$", n)):
            xml = z.read(name).decode("utf-8", errors="replace")
            for para in re.findall(r"<hp:p\b.*?</hp:p>", xml, flags=re.S):
                line = "".join(re.findall(r"<hp:t[^>]*>(.*?)</hp:t>", para, flags=re.S))
                out.append(unescape(re.sub(r"<[^>]+>", "", line)))
    return "\n".join(out)


def attachment_text(files):
    """첫 번째로 읽을 수 있는 PDF/HWPX 첨부의 글자와 파일 이름을 돌려준다."""
    for f in files:
        ext = f["name"].rsplit(".", 1)[-1].lower()
        reader = {"pdf": pdf_text, "hwpx": hwpx_text}.get(ext)
        if not reader or (ext == "pdf" and PdfReader is None):
            continue
        time.sleep(DELAY)
        try:
            text = reader(fetch_bytes(f["url"]))
        except Exception as e:  # 깨진 파일이어도 다른 공지는 계속 처리한다
            print(f"    첨부 읽기 실패({f['name']}): {e}")
            continue
        if text.strip():
            return text, f["name"]
    return "", ""


# 줄 앞의 번호·기호: '1.', '2)', '(3)', '가.', '나)', '①', '◦', '-', '※' 등 (여러 개 겹칠 수 있음)
BULLET = r"(?:\s*(?:\d{1,2}[.)]|\(\d{1,2}\)|[가나다라마바사아자차카타파하][.)]|[①-⑳○◦•·\-–▶▷※★]))*\s*"
DATE_RE = re.compile(r"(\d{4}\s*[.년/-]\s*)?\d{1,2}\s*[.월/]\s*\d{1,2}\s*일?(\s*\([월화수목금토일]\))?")


def clean(s):
    """앞쪽 번호·기호를 떼고 공백을 정리한 뒤 길이를 줄인다. 날짜로 시작하면 그대로 둔다."""
    s = s.strip()
    if not DATE_RE.match(s):
        s = re.sub(rf"^{BULLET}", "", s)
    s = " ".join(s.split())
    return s if len(s) <= FIELD_MAX else s[:FIELD_MAX].rstrip() + "…"


def find_field(lines, keys, need_date=False):
    """문서 앞에서부터 항목 값을 찾는다. 줄마다 두 형태를 본다.
    - '키 : 값' 형태 → 값 (비어 있으면 다음 줄)
    - 키로 끝나는 제목 줄(예: '2. 졸업인증제 신청 대상', '신청 기간') → 다음 줄
    need_date이면 값에 날짜가 있어야 한다."""
    colon = re.compile(rf"^{BULLET}[^:：]{{0,15}}?({keys})\s*[:：]\s*(.*)$")
    header = re.compile(rf"^{BULLET}[^:：]{{0,15}}?({keys})\s*(안내)?\s*$")
    for i, line in enumerate(lines):
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        m = colon.match(line)
        if m:
            val = m.group(2).strip() or nxt
        elif header.match(line):
            val = nxt
        else:
            continue
        if val.strip() and (not need_date or DATE_RE.search(val)):
            return clean(val)
    return ""


def guess_due(lines):
    """기한 항목을 못 찾았을 때: 날짜 범위(~)가 있는 줄 중
    '신청/접수/제출 … 기간' 줄 바로 뒤(3줄 이내)에 오는 것을 우선, 없으면 첫 날짜 줄."""
    cands = [i for i, l in enumerate(lines) if DATE_RE.search(l)]
    if not cands:
        return ""
    near = re.compile(r"(신청|접수|제출).{0,4}(기간|기한)")
    def score(i):
        s = 2 if "~" in lines[i] else 0
        if any(near.search(lines[j]) for j in range(max(0, i - 3), i)):
            s += 2
        return s
    best = max(cands, key=lambda i: (score(i), -i))
    return clean(lines[best])


def summarize(text):
    lines = [l for l in text.splitlines() if l.strip()]
    target = find_field(lines, TARGET_KEYS)
    due = find_field(lines, DUE_KEYS, need_date=True) or guess_due(lines)
    if not target and not due:
        first = next((l for l in lines if len(l.strip()) > 10), "")
        return clean(first) or "본문에서 내용을 찾지 못함"
    return f"대상: {target or '명시 없음'} / 기한: {due or '없음'}"


def read_detail(url):
    p = ViewParser()
    p.feed(fetch(url))
    body = "\n".join(" ".join(l.split()) for l in "".join(p.body).splitlines())
    source = "본문"
    if len(body.replace("\n", "")) < MIN_BODY:
        text, name = attachment_text(p.files)
        if text:
            body, source = text, f"첨부 {name}"
        elif p.files:
            source = "본문 없음(첨부를 읽지 못함)"
    return " ".join("".join(p.title).split()), body, source


def main():
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(fetch(BASE + "/robots.txt").splitlines())
    for path in (LIST_URL, BASE + "/bbs/nfupload_down.php"):
        if not rp.can_fetch(USER_AGENT, path):
            print(f"robots.txt가 {path} 수집을 허용하지 않아 중단합니다.")
            sys.exit(1)
    print("robots.txt 확인: 목록·상세·첨부 수집 허용")
    if PdfReader is None:
        print("pypdf가 없어 PDF 첨부는 건너뜁니다. (pip install pypdf)")

    time.sleep(DELAY)
    lp = NoticeParser()
    lp.feed(fetch(LIST_URL))
    # 상단 고정 공지와 일반 공지를 섞어 날짜가 최근인 순으로 5개
    recent = sorted(lp.rows, key=lambda r: datetime.strptime(r["날짜"], "%Y/%m/%d"), reverse=True)[:LIMIT]
    print(f"목록 {len(lp.rows)}건 중 최근 {len(recent)}건의 상세 페이지를 읽습니다.")

    rows = []
    for i, n in enumerate(recent, 1):
        time.sleep(DELAY)
        title, body, source = read_detail(n["링크"])
        summary = summarize(body)
        rows.append({"제목": title or n["제목"], "날짜": n["날짜"], "링크": n["링크"], "한 줄 요약": summary})
        print(f"  {i}. [{n['날짜']}] {title or n['제목']}\n     ({source}) {summary}")

    with open(OUT, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=["제목", "날짜", "링크", "한 줄 요약"])
        w.writeheader()
        w.writerows(rows)
    print(f"저장: {os.path.basename(OUT)} ({len(rows)}건)")


if __name__ == "__main__":
    main()
