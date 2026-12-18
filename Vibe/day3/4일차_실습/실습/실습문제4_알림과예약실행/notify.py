"""Discord 웹훅 알림과 실행 기록(run_log.txt)을 report.py·collect.py가 함께 쓰도록 모은 모듈.

- 웹훅 주소는 환경변수 DISCORD_WEBHOOK_URL, 없으면 이 폴더의 .env에서 읽는다.
  (.env는 저장소 루트 .gitignore로 Git에서 제외됨)
- 웹훅 주소는 메시지나 기록에 절대 넣지 않는다.
표준 라이브러리만 사용한다.
"""

import json
import os
import ssl
import sys
import urllib.error
import urllib.request
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(HERE, ".env")
LOG_PATH = os.path.join(HERE, "run_log.txt")

# macOS용 python.org 파이썬은 기본 인증서가 비어 있을 수 있어 시스템 인증서 묶음으로 검증한다.
SYSTEM_CA = "/etc/ssl/cert.pem"
SSL_CTX = ssl.create_default_context(cafile=SYSTEM_CA if os.path.exists(SYSTEM_CA) else None)


def read_env(path=ENV_PATH):
    """KEY=VALUE 형식의 .env를 읽는다. 빈 줄과 # 주석은 건너뛰고 따옴표는 벗긴다."""
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def webhook_url():
    return os.environ.get("DISCORD_WEBHOOK_URL") or read_env().get("DISCORD_WEBHOOK_URL")


def send_discord(message):
    """메시지를 보낸다. 보냈으면 True. 주소가 없거나 실패해도 예외를 던지지 않는다."""
    url = webhook_url()
    if not url:
        print("  Discord 알림 건너뜀: DISCORD_WEBHOOK_URL이 없습니다(.env 확인).")
        return False
    body = json.dumps({"content": message[:1900]}).encode("utf-8")  # Discord 한 메시지 2000자 제한
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json",
        # Discord는 파이썬 기본 User-Agent를 차단하므로 직접 지정한다.
        "User-Agent": "bootcamp-weekly-report (urllib)",
    })
    try:
        with urllib.request.urlopen(req, timeout=10, context=SSL_CTX) as res:
            print(f"  Discord 알림 전송 완료 (HTTP {res.status})")
            return True
    except (urllib.error.URLError, ValueError, OSError) as e:
        print(f"  Discord 알림 전송 실패: {e}", file=sys.stderr)
        return False


def log_run(script, status, detail=""):
    """run_log.txt에 한 줄 남긴다. 예: 2026-12-18 12:30:01  collect.py  실패  [목록 접속] HTTP Error 404"""
    line = f"{datetime.now():%Y-%m-%d %H:%M:%S}  {script}  {status}  {detail}".rstrip()
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(line + "\n")
