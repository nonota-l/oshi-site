// Cloudflare Pages Functions：/api/admin/comments（管理人だけ）
// GET  ?status=pending|approved|hidden … その状態のコメントを返す
// POST {id, action: "approve"|"hide"}  … 表示する／非表示にする（消さない）
// 必要な設定：ADMIN_TOKEN（シークレット）。送るときは「Authorization: Bearer 合言葉」を付ける。

const STATUS = ["pending", "approved", "hidden"];
const ACTIONS = { approve: "approved", hide: "hidden" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function sameText(a, b) {
  // 長さや中身で時間差が出ないように、ハッシュにしてから比べる
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(x, y);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (!env.DB) return json({ error: "データベースがつながっていません。" }, 503);
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 16) {
    return json({ error: "ADMIN_TOKEN（16文字以上）が設定されていません。" }, 503);
  }

  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!(await sameText(token, env.ADMIN_TOKEN))) return json({ error: "合言葉がちがいます。" }, 401);

  if (request.method === "GET") {
    const status = new URL(request.url).searchParams.get("status") || "pending";
    if (!STATUS.includes(status)) return json({ error: "状態の指定が正しくありません。" }, 400);
    const { results } = await env.DB.prepare(
      "SELECT id, page, name, body, status, created_at FROM comments WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 200"
    ).bind(status).all();
    return json({ comments: results });
  }

  if (request.method === "POST") {
    const input = await request.json().catch(() => ({}));
    const id = Number(input.id);
    const next = ACTIONS[input.action];
    if (!Number.isInteger(id) || !next) return json({ error: "指定が正しくありません。" }, 400);
    const r = await env.DB.prepare("UPDATE comments SET status = ? WHERE id = ?").bind(next, id).run();
    if (!r.meta || r.meta.changes === 0) return json({ error: "そのコメントは見つかりません。" }, 404);
    return json({ ok: true });
  }

  return json({ error: "使えない方法です。" }, 405);
}
