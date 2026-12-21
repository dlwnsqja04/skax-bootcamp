// profile 테이블의 content를 Gemini로 임베딩해 embedding 컬럼에 저장한다. (관리자 전용)
// 호출: x-admin-token: <EMBED_ADMIN_TOKEN 시크릿 값>
// 요청 본문: { "all": true } → 전체 다시 임베딩, 없으면 embedding이 비어 있는 항목만
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "models/gemini-embedding-2";
const DIMS = 768;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const adminToken = Deno.env.get("EMBED_ADMIN_TOKEN");
  if (!adminToken || req.headers.get("x-admin-token") !== adminToken) {
    return json({ error: "관리자만 호출할 수 있습니다." }, 403);
  }
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) return json({ error: "GEMINI_API_KEY 시크릿이 설정되지 않았습니다." }, 500);

  let all = false;
  try { all = (await req.json())?.all === true; } catch { /* 본문 없음 */ }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let q = sb.from("profile").select("id, section, title, content").order("id");
  if (!all) q = q.is("embedding", null);
  const { data: rows, error } = await q;
  if (error) return json({ error: "조회 실패: " + error.message }, 500);
  if (!rows.length) return json({ updated: [] });

  // 제목과 분류를 함께 넣어 검색 정확도를 높인다
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/${MODEL}:batchEmbedContents`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        requests: rows.map((r) => ({
          model: MODEL,
          content: { parts: [{ text: `[${r.section}] ${r.title}\n${r.content}` }] },
          taskType: "RETRIEVAL_DOCUMENT",
          outputDimensionality: DIMS,
        })),
      }),
    },
  );
  const out = await res.json();
  if (!res.ok) return json({ error: "Gemini 임베딩 실패: " + (out?.error?.message ?? res.status) }, 500);

  const updated: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const { error: upErr } = await sb
      .from("profile")
      .update({ embedding: JSON.stringify(out.embeddings[i].values) })
      .eq("id", rows[i].id);
    if (upErr) return json({ error: "저장 실패: " + upErr.message, updated }, 500);
    updated.push(rows[i].id);
  }
  return json({ updated, dims: DIMS, model: MODEL });
});
