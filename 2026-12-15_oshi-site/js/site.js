// ページの中身を data/*.json から作る。情報を変えたいときは JSON だけ直せばよい。
(function () {
  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  }

  async function loadJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(path + " を読めませんでした");
    return res.json();
  }

  async function renderSite() {
    const news = document.getElementById("news");
    const profile = document.getElementById("profile");
    const timeline = document.getElementById("timeline");
    const links = document.getElementById("links");
    if (!news && !profile && !timeline && !links) return;

    const data = await loadJSON("/data/site.json");

    if (links) {
      for (const l of data.links || []) {
        const li = el("li");
        // http・https のリンクだけを貼る。URL が空なら「準備中」と出す
        if (/^https?:\/\//.test(l.url || "")) {
          li.append(el("a", { href: l.url, target: "_blank", rel: "noopener" }, l.label));
        } else {
          li.append(el("span", {}, l.label + "（準備中）"));
        }
        links.append(li);
      }
    }

    if (news && !(data.news || []).length) {
      news.append(el("li", { class: "notice" }, "いまはお知らせはありません。"));
    }

    if (news) {
      for (const n of data.news || []) {
        const li = el("li");
        li.append(el("time", { datetime: n.date }, n.date));
        if (n.url) {
          const a = el("a", { href: n.url, target: "_blank", rel: "noopener" }, n.text);
          li.append(a);
        } else {
          li.append(el("span", {}, n.text));
        }
        news.append(li);
      }
    }

    if (profile) {
      for (const p of data.profile || []) {
        profile.append(el("dt", {}, p.label), el("dd", {}, p.value));
      }
    }

    if (timeline) {
      for (const t of data.timeline || []) {
        const li = el("li");
        li.append(el("span", { class: "year" }, t.year), document.createTextNode(t.text));
        timeline.append(li);
      }
    }
  }

  async function renderGallery() {
    const grid = document.getElementById("gallery");
    if (!grid) return;
    const photos = await loadJSON("/data/gallery.json");
    const filters = document.getElementById("filters");
    const box = document.getElementById("lightbox");
    const boxImg = box.querySelector("img");

    if (!photos.length) {
      const empty = document.getElementById("gallery-empty");
      if (empty) empty.hidden = false;
      return;
    }

    const tags = ["すべて", ...new Set(photos.map((p) => p.tag).filter(Boolean))];
    let current = "すべて";

    function draw() {
      grid.replaceChildren();
      for (const p of photos) {
        if (current !== "すべて" && p.tag !== current) continue;
        const fig = el("figure", { class: "photo" });
        if (p.src) {
          const img = el("img", { src: p.src, alt: p.caption, loading: "lazy" });
          img.addEventListener("click", () => {
            boxImg.src = p.src;
            boxImg.alt = p.caption;
            box.classList.add("open");
          });
          fig.append(img);
        } else {
          fig.append(el("div", { class: "placeholder" }, "写真をここに"));
        }
        const cap = el("figcaption", {}, p.caption);
        cap.append(el("small", {}, [p.date, p.tag].filter(Boolean).join(" ・ ")));
        fig.append(cap);
        grid.append(fig);
      }
    }

    for (const t of tags) {
      const b = el("button", { type: "button", "aria-pressed": String(t === current) }, t);
      b.addEventListener("click", () => {
        current = t;
        filters.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      });
      filters.append(b);
    }
    draw();

    const close = () => box.classList.remove("open");
    box.addEventListener("click", (e) => { if (e.target !== boxImg) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  }

  renderSite().catch(console.error);
  renderGallery().catch(console.error);
})();
