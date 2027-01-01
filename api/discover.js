const clean = (value) => String(value ?? "")
  .replace(/<[^>]*>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/\s+/g, " ")
  .trim();

function dateFromGdelt(value) {
  const m = String(value || "").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])).toISOString();
}

async function gdelt(query) {
  const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  url.searchParams.set("query", query);
  url.searchParams.set("mode", "ArtList");
  url.searchParams.set("format", "json");
  url.searchParams.set("maxrecords", "15");
  url.searchParams.set("sort", "HybridRel");
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "EverythingHub/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("GDELT HTTP " + response.status);
  const data = await response.json();
  return (Array.isArray(data.articles) ? data.articles : []).flatMap((article) => {
    const title = clean(article.title);
    const url = String(article.url || "");
    if (!title || !/^https?:\/\//i.test(url)) return [];
    let source = clean(article.domain);
    try { source = source || new URL(url).hostname; } catch { return []; }
    return [{ title, url, snippet: "", source, publishedAt: dateFromGdelt(article.seendate) }];
  });
}

async function bing(query) {
  const response = await fetch("https://www.bing.com/search?q=" + encodeURIComponent(query) + "&format=rss", {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml",
      "User-Agent": "Mozilla/5.0 (compatible; EverythingHub/1.0)",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Bing RSS HTTP " + response.status);
  const xml = await response.text();
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 15).flatMap((match) => {
    const item = match[1];
    const get = (name) => {
      const found = item.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
      return found ? clean(found[1]) : "";
    };
    const title = get("title");
    const url = get("link");
    if (!title || !/^https?:\/\//i.test(url)) return [];
    let source = "Web";
    try { source = new URL(url).hostname; } catch { return []; }
    return [{ title, url, snippet: get("description").slice(0, 400), source, publishedAt: get("pubDate") }];
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "GET required" });

  const query = String(req.query?.q || "").trim().slice(0, 160);
  if (query.length < 2) return res.status(400).json({ query, results: [], count: 0, error: "Enter at least two characters." });

  const topicMap = {
    world: "world news",
    technology: "technology OR artificial intelligence news",
    sports: "sports news",
    entertainment: "entertainment OR movies OR music news",
    business: "business OR economy OR markets news",
  };
  const searchQuery = topicMap[query.toLowerCase()] || query;
  let firstError = "";
  try {
    let results = await gdelt(searchQuery);
    let provider = "GDELT";
    if (!results.length) {
      results = await bing(searchQuery);
      provider = "Bing RSS fallback";
    }
    return res.status(200).json({
      query, results, count: results.length, provider,
      independentOfSupabase: true, fallbackUsed: provider !== "GDELT",
    });
  } catch (error) {
    firstError = String(error?.message || error).slice(0, 160);
  }
  try {
    const results = await bing(searchQuery);
    return res.status(200).json({
      query, results, count: results.length, provider: "Bing RSS fallback",
      independentOfSupabase: true, fallbackUsed: true,
    });
  } catch (error) {
    return res.status(502).json({
      query, results: [], count: 0, provider: "GDELT + Bing RSS",
      independentOfSupabase: true,
      error: firstError,
      fallbackError: String(error?.message || error).slice(0, 160),
    });
  }
};
