"""대구가톨릭대학교 학사공지(수업/학적) 첫 페이지에서 제목·날짜·링크를 모아 notices.csv로 저장한다.

- 수집 전에 robots.txt를 확인해 허용된 경로인지 검사한다.
- 요청 사이에 1초 이상 쉰다. 목록에서 잘린 제목은 상세 페이지에서 보완한다.
- 제목에 '장학', '취업', '마감'이 들어 있으면 키워드 열에 표시한다.
- 실패(robots.txt 확인 불가, 목록 접속 실패, 결과 0건, 저장 실패)하면 Discord 웹훅으로
  어느 단계에서 무슨 오류가 났는지 알리고, 기존 notices.csv는 그대로 둔다(notify.py).
- 실행할 때마다 성공/실패를 run_log.txt에 한 줄 남긴다.
표준 라이브러리만 사용한다.
"""

import csv
import os
import ssl
import sys
import time
import urllib.request
import urllib.robotparser
from html.parser import HTMLParser
from datetime import datetime
from urllib.parse import urljoin

HERE = os.path.dirname(os.path.abspath(__file__))
# 알림 모듈(notify.py)은 실습문제4_알림과예약실행 폴더에 있다
sys.path.insert(0, os.path.join(HERE, "..", "실습문제4_알림과예약실행"))
from notify import log_run, send_discord  # noqa: E402

BASE = "https://www.cu.ac.kr"
LIST_URL = BASE + "/plaza/notice/lesson"
USER_AGENT = "Mozilla/5.0 (bootcamp-practice-crawler)"
KEYWORDS = ["장학", "취업", "마감"]
DELAY = 1.5  # 요청 사이 대기 시간(초)
OUT = os.path.join(HERE, "notices.csv")  # 어디서 실행해도 이 폴더에 저장


# python.org에서 받은 macOS용 Python은 기본 인증서가 비어 있을 수 있어
# macOS 시스템 인증서 묶음이 있으면 그것으로 검증한다(검증 자체는 끄지 않음).
SYSTEM_CA = "/etc/ssl/cert.pem"
SSL_CTX = ssl.create_default_context(cafile=SYSTEM_CA if os.path.exists(SYSTEM_CA) else None)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=15, context=SSL_CTX) as res:
        return res.read().decode("utf-8", errors="replace")


class NoticeParser(HTMLParser):
    """board_list 표의 <tbody> 행에서 번호(공지 여부), 제목, 링크, 등록일을 뽑는다."""

    def __init__(self):
        super().__init__()
        self.in_tbody = False
        self.row = None      # 현재 행의 셀 텍스트 목록
        self.cell = None     # 현재 셀 텍스트 조각
        self.link = None     # 제목 링크
        self.in_title_a = False
        self.title = []
        self.rows = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "tbody":
            self.in_tbody = True
        elif self.in_tbody and tag == "tr":
            self.row, self.link, self.title = [], None, []
        elif self.row is not None and tag == "td":
            self.cell = []
        elif self.row is not None and tag == "a":
            href = a.get("href", "")
            if "mode=view" in href and self.link is None:
                self.link = urljoin(LIST_URL, href)
                self.in_title_a = True

    def handle_endtag(self, tag):
        if tag == "tbody":
            self.in_tbody = False
        elif tag == "a":
            self.in_title_a = False
        elif tag == "td" and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.link:
                # 셀 순서: 번호, 제목, 첨부, 작성자, 등록일, 조회수
                self.rows.append({
                    "구분": "공지" if "공지" in self.row[0] else "일반",
                    "제목": " ".join("".join(self.title).split()),
                    "날짜": self.row[4] if len(self.row) > 4 else "",
                    "링크": self.link,
                })
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)
        if self.in_title_a:
            self.title.append(data)


class ViewTitleParser(HTMLParser):
    """상세 페이지의 <div class="view_info"> 안 <h6>에서 전체 제목을 뽑는다."""

    def __init__(self):
        super().__init__()
        self.in_info = False
        self.in_h6 = False
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag == "div" and "view_info" in (dict(attrs).get("class") or ""):
            self.in_info = True
        elif self.in_info and tag == "h6":
            self.in_h6 = True

    def handle_endtag(self, tag):
        if tag == "h6" and self.in_h6:
            self.in_h6 = False
            self.in_info = False

    def handle_data(self, data):
        if self.in_h6:
            self.parts.append(data)

    @property
    def title(self):
        return " ".join("".join(self.parts).split())


def full_title(url):
    p = ViewTitleParser()
    p.feed(fetch(url))
    return p.title


class CollectError(Exception):
    """수집 실패. stage는 실패한 단계 이름, detail은 오류 내용."""

    def __init__(self, stage, detail):
        super().__init__(f"[{stage}] {detail}")
        self.stage, self.detail = stage, str(detail)


def run():
    """수집해서 notices.csv에 저장하고 공지 목록을 돌려준다. 실패하면 CollectError."""
    # 1) robots.txt 확인
    try:
        rp = urllib.robotparser.RobotFileParser()
        rp.parse(fetch(BASE + "/robots.txt").splitlines())
    except Exception as e:
        raise CollectError("robots.txt 확인", e)
    if not rp.can_fetch(USER_AGENT, LIST_URL):
        raise CollectError("robots.txt 확인", f"{LIST_URL} 수집이 허용되지 않음")
    print(f"robots.txt 확인: {LIST_URL} 수집 허용")

    time.sleep(DELAY)

    # 2) 첫 페이지 수집
    try:
        html = fetch(LIST_URL)
    except Exception as e:
        raise CollectError("목록 접속", e)
    parser = NoticeParser()
    parser.feed(html)
    notices = parser.rows
    if not notices:
        raise CollectError("결과 확인", "수집 결과 0건 (주소가 틀렸거나 페이지 구조가 바뀌었을 수 있음)")

    # 3) 목록에서 '..'으로 잘린 제목은 상세 페이지에서 전체 제목을 가져온다
    #    (보완 실패는 치명적이지 않으므로 목록 제목을 그대로 둔다)
    truncated = [n for n in notices if n["제목"].endswith("..")]
    for n in truncated:
        time.sleep(DELAY)
        try:
            title = full_title(n["링크"])
        except Exception as e:
            title = ""
            print(f"상세 페이지를 읽지 못했습니다({e}): {n['제목']}")
        if not title:
            print(f"전체 제목을 찾지 못해 목록 제목을 그대로 둡니다: {n['제목']}")
            continue
        n["제목"] = title
    if truncated:
        print(f"잘린 제목 {len(truncated)}건을 상세 페이지에서 보완했습니다.")

    # 4) 키워드 표시
    for n in notices:
        n["키워드"] = "|".join(k for k in KEYWORDS if k in n["제목"])

    # 5) CSV 저장 (엑셀에서 한글이 깨지지 않도록 utf-8-sig).
    #    임시 파일에 다 쓴 뒤 바꿔치기해서, 저장 도중 실패해도 기존 파일이 망가지지 않게 한다.
    tmp = OUT + ".tmp"
    try:
        with open(tmp, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=["구분", "제목", "날짜", "링크", "키워드"])
            w.writeheader()
            w.writerows(notices)
        os.replace(tmp, OUT)
    except OSError as e:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise CollectError("저장", e)
    return notices


def main():
    try:
        notices = run()
    except Exception as e:
        stage, detail = (e.stage, e.detail) if isinstance(e, CollectError) else ("알 수 없음", repr(e))
        print(f"수집 실패 [{stage}] {detail}", file=sys.stderr)
        log_run("collect.py", "실패", f"[{stage}] {detail}")
        # 알림에는 단계와 오류 내용만 넣는다(웹훅 주소·개인정보 없음)
        send_discord(f"⚠️ 공지 수집 실패 (collect.py)\n단계: {stage}\n오류: {detail}\n"
                     f"시각: {datetime.now():%Y-%m-%d %H:%M}\n기존 notices.csv는 그대로 둡니다.")
        sys.exit(1)

    log_run("collect.py", "성공", f"{len(notices)}건")
    print(f"수집 건수: {len(notices)}건 → {os.path.basename(OUT)}")
    for k in KEYWORDS:
        hits = [n["제목"] for n in notices if k in n["제목"]]
        print(f"  '{k}': {len(hits)}건")
        for t in hits:
            print(f"     - {t}")


if __name__ == "__main__":
    main()
