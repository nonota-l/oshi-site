// コメント欄。data-comments="ページ名" の箱の中に、書く欄と一覧を作る。
// Turnstile（ロボットよけ）を使うときは、Cloudflare で発行した「サイトキー」をここに入れる。
const TURNSTILE_SITE_KEY = "";

(function () {
  const boxes = document.querySelectorAll("[data-comments]");
  if (!boxes.length) return;

  if (TURNSTILE_SITE_KEY) {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    document.head.append(s);
  }

  function fmt(dt) {
    // D1 の時刻は UTC。見る人の時刻に直す
    const d = new Date(dt.replace(" ", "T") + "Z");
    return isNaN(d) ? dt : d.toLocaleString("ja-JP", { dateStyle: "medium", timeStyle: "short" });
  }

  boxes.forEach((box) => {
    const page = box.dataset.comments;
    box.innerHTML = `
      <form novalidate>
        <div>
          <label for="c-name-${page}">ニックネーム（30文字まで）</label>
          <input id="c-name-${page}" name="name" maxlength="30" required autocomplete="nickname">
        </div>
        <div>
          <label for="c-body-${page}">コメント（1000文字まで）</label>
          <textarea id="c-body-${page}" name="body" maxlength="1000" required></textarea>
        </div>
        <div class="hp" aria-hidden="true">
          <label>ここは空のままにしてください<input name="website" tabindex="-1" autocomplete="off"></label>
        </div>
        ${TURNSTILE_SITE_KEY ? `<div class="cf-turnstile" data-sitekey="${TURNSTILE_SITE_KEY}"></div>` : ""}
        <button class="btn" type="submit">送る</button>
        <p class="status" role="status"></p>
        <p class="notice">コメントは、管理人が確認してから表示されます。本名・住所・連絡先など、個人が分かることは書かないでください。</p>
      </form>
      <ul class="comment-list"></ul>`;

    const form = box.querySelector("form");
    const list = box.querySelector(".comment-list");
    const status = box.querySelector(".status");
    const btn = form.querySelector("button");

    function setStatus(text, kind) {
      status.textContent = text;
      status.className = "status" + (kind ? " " + kind : "");
    }

    async function load() {
      try {
        const res = await fetch(`/api/comments?page=${encodeURIComponent(page)}`);
        if (!res.ok) throw new Error();
        const { comments } = await res.json();
        list.replaceChildren();
        if (!comments.length) {
          const li = document.createElement("li");
          li.className = "notice";
          li.textContent = "まだコメントはありません。";
          list.append(li);
          return;
        }
        for (const c of comments) {
          const li = document.createElement("li");
          const meta = document.createElement("div");
          meta.className = "meta";
          meta.textContent = `${c.name} ・ ${fmt(c.created_at)}`;
          const p = document.createElement("p");
          p.textContent = c.body; // 文字として入れる（HTML として扱わない）
          li.append(meta, p);
          list.append(li);
        }
      } catch {
        list.replaceChildren();
        const li = document.createElement("li");
        li.className = "notice";
        li.textContent = "コメントは、Cloudflare で公開したあとに使えます。";
        list.append(li);
      }
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get("name") || "").trim();
      const body = String(fd.get("body") || "").trim();
      if (!name || !body) return setStatus("ニックネームとコメントを入れてください。", "err");

      btn.disabled = true;
      setStatus("送っています…");
      try {
        const res = await fetch("/api/comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page,
            name,
            body,
            website: fd.get("website") || "",
            token: fd.get("cf-turnstile-response") || "",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "送れませんでした。");
        form.reset();
        if (window.turnstile) window.turnstile.reset();
        setStatus("送りました。管理人が確認したら表示されます。", "ok");
      } catch (err) {
        setStatus(err.message || "送れませんでした。", "err");
      } finally {
        btn.disabled = false;
      }
    });

    load();
  });
})();
