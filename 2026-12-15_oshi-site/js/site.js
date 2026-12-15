// ページの中身を data/*.json から作る。情報を変えたいときは JSON だけ直せばよい。
(function () {
  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  }
  const isWeb = (u) => /^https?:\/\//.test(u || "");

  async function loadJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(path + " を読めませんでした");
    return res.json();
  }

  function today() {
    // 見る人の国の「今日」（toISOString は使わない）
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function renderLinks(ul, links) {
    for (const l of links || []) {
      const li = el("li");
      if (isWeb(l.url)) li.append(el("a", { href: l.url, target: "_blank", rel: "noopener" }, l.label));
      else li.append(el("span", {}, l.label + "（準備中）"));
      ul.append(li);
    }
  }

  function renderSchedule(ul, rows) {
    const SHOW = 5;
    const t = today();
    const week = ["日", "月", "火", "水", "木", "金", "土"];
    const upcoming = (rows || []).filter((r) => r.date >= t);
    if (!upcoming.length) {
      ul.append(el("li", { class: "notice" }, "いま載せている予定は、すべて終わりました。TimeTree で新しい予定を見てください。"));
      return;
    }
    for (const r of upcoming) {
      const [y, m, d] = r.date.split("-").map(Number);
      const wd = week[new Date(y, m - 1, d).getDay()];
      const li = el("li", { class: r.kind.includes("単独") ? "solo" : "" });

      const date = el("div", { class: "date" });
      date.append(el("small", {}, `${m}月`), el("b", {}, String(d)), el("small", {}, `（${wd}）`));

      const body = el("div");
      const meta = el("div", { class: "meta" });
      meta.append(el("span", { class: "tag" }, r.kind), document.createTextNode(r.place || ""));
      body.append(el("div", { class: "title" }, r.title), meta);

      const acts = el("div", { class: "acts" });
      if (isWeb(r.ticket)) acts.append(el("a", { class: "chip ticket", href: r.ticket, target: "_blank", rel: "noopener" }, "チケット"));
      if (isWeb(r.detail)) acts.append(el("a", { class: "chip", href: r.detail, target: "_blank", rel: "noopener" }, "くわしく"));

      li.append(date, body, acts);
      if (ul.children.length >= SHOW) li.hidden = true;
      ul.append(li);
    }
    const rest = upcoming.length - SHOW;
    if (rest > 0) {
      const btn = el("button", { class: "more", type: "button", "aria-expanded": "false" }, `もっと見る（あと${rest}件）`);
      btn.addEventListener("click", () => {
        const open = btn.getAttribute("aria-expanded") === "true";
        [...ul.children].forEach((li, i) => { if (i >= SHOW) li.hidden = open; });
        btn.setAttribute("aria-expanded", String(!open));
        btn.textContent = open ? `もっと見る（あと${rest}件）` : "閉じる";
        if (open) ul.scrollIntoView({ block: "start", behavior: "smooth" });
      });
      ul.after(btn);
    }
  }

  async function renderSite() {
    const ids = ["news", "profile", "timeline", "links", "hero-links", "hero-photo", "schedule"];
    const box = Object.fromEntries(ids.map((i) => [i, document.getElementById(i)]));
    if (!Object.values(box).some(Boolean)) return;

    const data = await loadJSON("/data/site.json");

    if (box.links) renderLinks(box.links, data.links);
    if (box["hero-links"]) renderLinks(box["hero-links"], (data.group_links || []).filter((l) => l.label !== "TimeTree").map((l) => ({ label: `公式 ${l.label}`, url: l.url })));

    // トップの写真：X の画像をそのまま表示し、元の投稿へのリンクと出所を付ける
    const hero = data.hero || {};
    if (box["hero-photo"] && isWeb(hero.image)) {
      const img = box["hero-photo"].querySelector("img");
      img.src = hero.image;
      img.alt = hero.alt || "";
      if (isWeb(hero.post)) box["hero-photo"].href = hero.post;
      box["hero-photo"].hidden = false;
      const credit = document.getElementById("hero-credit");
      if (credit && hero.credit) {
        credit.append(document.createTextNode("写真："));
        credit.append(isWeb(hero.post) ? el("a", { href: hero.post, target: "_blank", rel: "noopener" }, hero.credit) : el("span", {}, hero.credit));
        if (hero.note) credit.append(document.createTextNode(`（${hero.note}）`));
        credit.hidden = false;
      }
    }

    if (box.news) {
      for (const n of data.news || []) {
        const li = el("li");
        li.append(el("time", { datetime: n.date }, n.date));
        li.append(isWeb(n.url) ? el("a", { href: n.url, target: "_blank", rel: "noopener" }, n.text) : el("span", {}, n.text));
        box.news.append(li);
      }
    }

    if (box.schedule) {
      // まず TimeTree から自動で読む。読めないときは site.json の予定を出す
      let rows = data.schedule;
      try {
        const res = await fetch("/api/schedule");
        if (res.ok) {
          const live = await res.json();
          if (Array.isArray(live.schedule) && live.schedule.length) rows = live.schedule;
        }
      } catch (e) { /* site.json の予定を使う */ }
      renderSchedule(box.schedule, rows);
    }

    const gl = document.getElementById("group-links");
    if (gl) for (const l of data.group_links || []) {
      if (!isWeb(l.url)) continue;
      const li = el("li"); li.append(el("a", { href: l.url, target: "_blank", rel: "noopener" }, `公式 ${l.label}`)); gl.append(li);
    }
    const mb = document.getElementById("members");
    if (mb) for (const m of data.members || []) {
      const li = el("li", { class: m.name === "雛城ののか" ? "me" : "" });
      li.style.setProperty("--mc", m.hex || "#ccc");
      const head = el("div", { class: "m-head" });
      head.append(el("span", { class: "m-dot", "aria-hidden": "true" }), el("b", {}, m.name), el("small", {}, m.color));
      const sns = el("div", { class: "m-sns" });
      for (const [k, label] of [["x", "X"], ["instagram", "Instagram"], ["tiktok", "TikTok"]]) {
        if (isWeb(m[k])) sns.append(el("a", { href: m[k], target: "_blank", rel: "noopener", "aria-label": `${m.name}の${label}` }, label));
      }
      const body = el("div", { class: "m-body" }); body.append(head, sns);
      if (isWeb(m.icon)) {
        const a = el("a", { class: "m-icon", href: isWeb(m.icon_post) ? m.icon_post : m.icon, target: "_blank", rel: "noopener", "aria-label": `${m.name}のアー写（公式 X）` });
        a.style.backgroundImage = `url("${m.icon}")`;
        // 顔（写真の中の位置％）がアイコンのまん中に来るように、一人ずつ位置を合わせる
        const Z = 2.8, R = 1.5, [fx, fy] = m.icon_face || [50, 18];
        a.style.backgroundSize = `${Z * 100}% auto`;
        a.style.backgroundPosition = `${((Z * fx / 100 - 0.5) / (Z - 1)) * 100}% ${((Z * R * fy / 100 - 0.5) / (Z * R - 1)) * 100}%`;
        li.append(a);
      }
      li.append(body); mb.append(li);
    }
    if (box.profile) {
      for (const p of data.profile || []) box.profile.append(el("dt", {}, p.label), el("dd", {}, p.value));
    }

    const fillTimeline = (ul, rows) => {
      for (const t of rows || []) {
        const li = el("li");
        li.append(el("span", { class: "year" }, t.year), document.createTextNode(t.text));
        ul.append(li);
      }
    };
    if (box.timeline) fillTimeline(box.timeline, data.timeline);
    const gt = document.getElementById("group-timeline");
    if (gt) fillTimeline(gt, data.group_timeline);
    const gp = document.getElementById("group-profile");
    if (gp) for (const p of data.group_profile || []) gp.append(el("dt", {}, p.label), el("dd", {}, p.value));

    // 推しメンの写真
    const op = document.getElementById("oshi-photo"), o = data.oshi_photo || {};
    if (op && isWeb(o.image)) {
      const img = op.querySelector("img");
      img.src = o.image; img.alt = o.alt || "";
      if (isWeb(o.post)) op.href = o.post;
      op.hidden = false;
      const oc = document.getElementById("oshi-credit");
      if (oc && o.credit) {
        oc.append(document.createTextNode("写真："), isWeb(o.post) ? el("a", { href: o.post, target: "_blank", rel: "noopener" }, o.credit) : el("span", {}, o.credit));
        oc.hidden = false;
      }
    }
  }

  // 写真：公式 X の投稿を、X の埋め込みで並べる
  async function renderGallery() {
    const grid = document.getElementById("gallery");
    if (!grid) return;
    const posts = (await loadJSON(grid.dataset.src || "/data/gallery.json")).filter((p) =>
      /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+/.test(p.url || "")
    );
    if (!posts.length) {
      const empty = document.getElementById("gallery-empty");
      if (empty) empty.hidden = false;
      return;
    }
    // group（見出し）ごとにまとめる。並びは JSON に書いた順
    const groups = [];
    for (const p of posts) {
      const name = p.group || "";
      let g = groups.find((x) => x.name === name);
      if (!g) groups.push((g = { name, items: [] }));
      g.items.push(p);
    }
    const holders = [];
    for (const g of groups) {
      if (g.name) grid.append(el("h3", { class: "posts-title" }, g.name));
      const box = el("div", { class: "posts" });
      for (const p of g.items) {
        const id = p.url.match(/status\/(\d+)/)[1];
        const wrap = el("div", { class: "post" });
        // 画面に近づいたものから1件ずつ読み込む（一度に全部読むと、スマホでとても遅くなるため）
        const ph = el("div", { class: "x-ph", "data-id": id });
        ph.append(el("a", { href: `https://x.com/i/status/${id}`, target: "_blank", rel: "noopener" }, "X の投稿を見る"));
        wrap.append(ph);
        if (p.caption) wrap.append(el("p", {}, p.caption));
        box.append(wrap);
        holders.push(ph);
      }
      grid.append(box);
    }
    const s = el("script", { src: "https://platform.twitter.com/widgets.js", async: "" });
    s.onload = () => {
      const tw = window.twttr;
      if (!tw || !tw.widgets) return;
      const show = (ph) => {
        ph.classList.add("loading");
        tw.widgets.createTweet(ph.dataset.id, ph, { lang: "ja", dnt: true, conversation: "none" }).then((w) => {
          ph.classList.remove("loading");
          if (w) { ph.classList.add("loaded"); const a = ph.querySelector(":scope > a"); if (a) a.remove(); }
        });
      };
      if (!("IntersectionObserver" in window)) { holders.forEach(show); return; }
      const io = new IntersectionObserver((ents) => {
        for (const e of ents) if (e.isIntersecting) { io.unobserve(e.target); show(e.target); }
      }, { rootMargin: "800px 0px" });
      holders.forEach((ph) => io.observe(ph));
    };
    document.body.append(s);
  }

  renderSite().catch(console.error);
  renderGallery().catch(console.error);
})();
