"""Steam 뉴스(Le Mans Ultimate, appid 2399420)에서 최근 반년치 제목·날짜·링크를 모아 steam_news.csv로 저장한다.

- 뉴스 페이지(/news/app/...)는 목록을 JavaScript로 불러와 HTML에 내용이 없다.
  그래서 같은 store 도메인에서 그 페이지가 쓰는 이벤트 목록 주소(/events/...)를 읽는다.
  (api.steampowered.com은 robots.txt가 전부 막고 있어 쓰지 않는다.)
- 수집 전에 robots.txt로 두 경로가 허용되는지 확인하고, 요청 사이에 1초 이상 쉰다.
- 제목에 키워드가 들어 있으면 키워드 열에 표시한다.
"""

import csv
import json
import os
import re
import sys
import time
import urllib.robotparser
from datetime import date, datetime, timedelta, timezone

from collect import DELAY, USER_AGENT, fetch  # SSL 설정·User-Agent를 그대로 쓴다

APPID = 2399420
STORE = "https://store.steampowered.com"
NEWS_URL = f"{STORE}/news/app/{APPID}"
EVENTS_URL = (f"{STORE}/events/ajaxgetpartnereventspageable/"
              f"?clan_accountid=0&appid={APPID}&offset={{offset}}&count={{count}}&l=english")
PAGE = 100
MONTHS = 6
# 한국은 서머타임이 없어 UTC+9 고정. (ZoneInfo("Asia/Seoul")는 Windows에 tzdata가 없으면 오류)
KST = timezone(timedelta(hours=9), "KST")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "steam_news.csv")  # 이 폴더에 저장

# 표시 이름 → 제목에서 찾을 영어 단어(대소문자 무시, 단어 단위)
KEYWORDS = {
    "핫픽스": r"hotfix",
    "패치": r"patch|release notes|change notes",
    "DLC": r"dlc",
    "할인": r"sale|deal|discount",
    "대회": r"championships?|esports|challenge",
    "커뮤니티": r"community",
}


def months_ago(d, n):
    y, m = divmod(d.year * 12 + d.month - 1 - n, 12)
    m += 1
    for day in (d.day, 30, 29, 28):  # 말일 보정
        try:
            return date(y, m, day)
        except ValueError:
            continue


def match_keywords(title):
    return [k for k, pat in KEYWORDS.items() if re.search(rf"\b(?:{pat})\b", title, re.I)]


def main():
    # 1) robots.txt 확인
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(fetch(STORE + "/robots.txt").splitlines())
    for url in (NEWS_URL, EVENTS_URL.format(offset=0, count=PAGE)):
        if not rp.can_fetch(USER_AGENT, url):
            print(f"robots.txt가 {url} 수집을 허용하지 않아 중단합니다.")
            sys.exit(1)
    print("robots.txt 확인: 뉴스 페이지와 이벤트 목록 주소 모두 수집 허용")

    today = datetime.now(KST).date()
    since = months_ago(today, MONTHS)

    # 2) 반년 전보다 오래된 글이 나올 때까지 100건씩 받는다
    news, offset = [], 0
    while True:
        time.sleep(DELAY)
        data = json.loads(fetch(EVENTS_URL.format(offset=offset, count=PAGE)))
        events = data.get("events") or []
        for e in events:
            if not e.get("published") or e.get("hidden") or e.get("unlisted"):
                continue
            d = datetime.fromtimestamp(e["rtime32_start_time"], KST).date()
            if since <= d <= today:
                title = " ".join(e["event_name"].split())
                news.append({
                    "제목": title,
                    "날짜": d.strftime("%Y/%m/%d"),
                    "링크": f"{NEWS_URL}/view/{e['gid']}",
                    "키워드": "|".join(match_keywords(title)),
                })
        oldest = min((datetime.fromtimestamp(e["rtime32_start_time"], KST).date() for e in events),
                     default=since)
        if len(events) < PAGE or oldest < since:
            break
        offset += PAGE

    news.sort(key=lambda r: r["날짜"], reverse=True)

    # 3) CSV 저장 (엑셀에서 한글이 깨지지 않도록 utf-8-sig)
    with open(OUT, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=["제목", "날짜", "링크", "키워드"])
        w.writeheader()
        w.writerows(news)

    print(f"기간 {since} ~ {today} · 수집 건수: {len(news)}건 → {os.path.basename(OUT)}")
    for k in KEYWORDS:
        print(f"  '{k}': {sum(1 for n in news if k in n['키워드'].split('|'))}건")


if __name__ == "__main__":
    main()
