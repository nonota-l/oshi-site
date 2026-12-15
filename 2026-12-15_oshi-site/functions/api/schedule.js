// Cloudflare Pages Functions：/api/schedule
// パスクロ公式の TimeTree（公開カレンダー）から、今日から約3か月分の予定を読んで返す。
// TimeTree に新しい予定が入ると、サイトにも自動で出る（1時間ごとに読みなおす）。
// 読めなかったときは 502 を返し、ページ側は data/site.json の schedule を代わりに出す。

const CAL = "pastel_closet";
const API = `https://timetreeapp.com/api/v2/public_calendars/${CAL}/public_events`;
const DAY = 864e5;
const JST = 9 * 3600e3;
const CHUNK_DAYS = 30; // TimeTree は1回に長い期間を頼むと断るので、30日ずつ読む
const CHUNKS = 3;
const CACHE_SECONDS = 3600;

function json(data, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge ? `public, max-age=300, s-maxage=${maxAge}` : "no-store",
    },
  });
}

// 「〇〇 @ 会場」を、名前と会場に分ける
function splitTitle(title, location) {
  const t = (title || "").trim();
  const i = Math.max(t.lastIndexOf("@"), t.lastIndexOf("＠"));
  if (i > 0) return { title: t.slice(0, i).trim(), place: t.slice(i + 1).trim() || location || "" };
  return { title: t, place: location || "" };
}

// チケットのリンク：link_url か、メモの中の最初の URL（http が抜けていれば足す）
function findTicket(e) {
  const fix = (u) => (/^https?:\/\//i.test(u) ? u : "https://" + u).replace(/[、。）)」』】]+$/, "");
  if (e.link_url) return fix(e.link_url.trim());
  const m = (e.note || "").match(/(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|jp|me|ly|link|tokyo|info|io)\/[^\s　]+/i);
  return m ? fix(m[0]) : "";
}

function jstDate(e) {
  const ms = e.all_day ? e.start_at : e.start_at + JST;
  return new Date(ms).toISOString().slice(0, 10);
}

export async function onRequestGet({ request, waitUntil }) {
  const cache = caches.default;
  const key = new Request(new URL("/api/schedule", request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  // 日本の今日の 0 時から
  const now = Date.now();
  const todayJst = Math.floor((now + JST) / DAY) * DAY - JST;

  const seen = new Set();
  const rows = [];
  try {
    for (let c = 0; c < CHUNKS; c++) {
      const from = todayJst + c * CHUNK_DAYS * DAY;
      const to = from + CHUNK_DAYS * DAY;
      const res = await fetch(`${API}?from=${from}&to=${to}&utc_offset=32400`, {
        headers: { "User-Agent": "oshi-site (fan site schedule)" },
      });
      if (!res.ok) throw new Error("TimeTree " + res.status);
      const data = await res.json();
      for (const e of data.public_events || []) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        const { title, place } = splitTitle(e.title, e.location_name);
        const label = (e.public_calendar_label && e.public_calendar_label.name) || "";
        rows.push({
          date: jstDate(e),
          title,
          place,
          kind: label.includes("単独") ? "単独・主催" : label || "ライブ",
          ticket: findTicket(e),
          detail: e.url || "",
        });
      }
    }
  } catch (err) {
    return json({ error: "TimeTree の予定を読めませんでした。" }, 502);
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  const res = json({ source: "TimeTree（パスクロ公式）", schedule: rows }, 200, CACHE_SECONDS);
  waitUntil(cache.put(key, res.clone()));
  return res;
}
