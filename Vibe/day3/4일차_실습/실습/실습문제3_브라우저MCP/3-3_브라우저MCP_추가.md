# 3-3 브라우저 MCP 추가하기

- 날짜: 2026-12-18
- 상태: 완료 (Playwright MCP 연결됨)

## 명령

```
claude mcp add playwright -- npx @playwright/mcp@latest   # MCP 서버 추가
claude mcp list                                           # 연결 상태 확인
claude                                                    # Claude Code 실행 후
/mcp                                                      # 대화 안에서 연결된 MCP와 도구 목록 확인
```

| 부분 | 뜻 |
|---|---|
| `claude mcp add` | MCP 서버 추가 |
| `playwright` | 이 서버의 이름 |
| `npx @playwright/mcp@latest` | 서버를 실행하는 명령 |
| `/mcp` | 대화 안에서 상태 확인 |

## 확인 결과 (`claude mcp list`, `claude mcp get playwright`)

```
playwright: npx @playwright/mcp@latest - ✔ Connected

  Scope: User config (available in all your projects)
  Status: ✔ Connected
  Type: stdio
  Command: npx
  Args: @playwright/mcp@latest
```

- 범위가 User config라 모든 프로젝트에서 쓸 수 있습니다.
- 지우려면: `claude mcp remove playwright -s user`
- 이 서버로 한 실습: `3-5_브라우저조작_공지표.md`
