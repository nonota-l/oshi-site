// Cloudflare Pages Functions：/api/comments
// GET  ?page=top        … 承認ずみのコメントを新しい順に返す
// POST {page,name,body} … コメントを「承認待ち」で保存する
// 必要な設定：D1 のバインド名 DB。ロボットよけを使うなら TURNSTILE_SECRET（シークレット）。
// メールで知らせるなら RESEND_API_KEY（シークレット）と NOTIFY_EMAIL（送り先。公開の場所には書かない）。

const PAGE_RE = /^[a-z0-9-]{1,40}$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "データベースがつながっていません。" }, 503);
  const page = new URL(request.url).searchParams.get("page") || "";
  if (!PAGE_RE.test(page)) return json({ error: "ページの指定が正しくありません。" }, 400);

  const { results } = await env.DB.prepare(
    "SELECT id, name, body, created_at FROM comments WHERE page = ? AND status = 'approved' ORDER BY created_at DESC, id DESC LIMIT 100"
  ).bind(page).all();
  return json({ comments: results });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: "データベースがつながっていません。" }, 503);

  let input;
  try {
    input = await request.json();
  } catch {
    return json({ error: "送られた内容を読めませんでした。" }, 400);
  }

  // わな（人には見えない欄）に何か入っていたらロボットとみなし、保存せずに成功のふりをする
  if (input.website) return json({ ok: true });

  const page = String(input.page || "");
  const name = String(input.name || "").trim();
  const body = String(input.body || "").trim();
  if (!PAGE_RE.test(page)) return json({ error: "ページの指定が正しくありません。" }, 400);
  if (name.length < 1 || name.length > 30) return json({ error: "ニックネームは1〜30文字で入れてください。" }, 400);
  if (body.length < 1 || body.length > 1000) return json({ error: "コメントは1〜1000文字で入れてください。" }, 400);

  if (env.TURNSTILE_SECRET) {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET);
    form.append("response", String(input.token || ""));
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) form.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const v = await r.json().catch(() => ({}));
    if (!v.success) return json({ error: "ロボットよけの確認ができませんでした。もう一度ためしてください。" }, 400);
  }

  // IP アドレスなど、書いた人を特定できる情報は保存しない
  await env.DB.prepare("INSERT INTO comments (page, name, body) VALUES (?, ?, ?)")
    .bind(page, name, body)
    .run();
  // 承認待ちのコメントが来たことを、メールで知らせる（失敗してもコメントの保存には影響させない）
  if (env.RESEND_API_KEY && env.NOTIFY_EMAIL) {
    const site = new URL(request.url).origin;
    const send = fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.NOTIFY_FROM || "Pastel Closet 応援サイト <onboarding@resend.dev>",
        to: [env.NOTIFY_EMAIL],
        subject: `【応援サイト】新しいコメント（${page}）`,
        text: `新しいコメントが届きました。承認するまでサイトには出ません。\n\nページ：${page}\nニックネーム：${name}\n\n${body}\n\n承認はこちら：${site}/admin.html`,
      }),
    }).catch(() => {});
    if (typeof waitUntil === "function") waitUntil(send); else await send;
  }
  return json({ ok: true }, 201);
}
