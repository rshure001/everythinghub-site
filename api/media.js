const CACHE = "public, s-maxage=180, stale-while-revalidate=300";

function decode(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/<!\[CDATA\[|\]\]>/g, "")
    .trim();
}
function plain(value) {
  return decode(String(value ?? "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").trim();
}
function tag(source, name) {
  const match = source.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return match ? decode(match[1]) : "";
}
function attrs(source) {
  const out = {};
  for (const match of source.matchAll(/([\w:-]+)=["']([^"']+)["']/g)) out[match[1].toLowerCase()] = decode(match[2]);
  return out;
}

async function bing(query, type) {
  const endpoint = type === "video" ? "videos" : "images";
  const response = await fetch("https://www.bing.com/" + endpoint + "/search?q=" + encodeURIComponent(query) + "&format=rss", {
    headers: { Accept: "application/rss+xml, application/xml, text/xml, */*", "User-Agent": "Mozilla/5.0 (compatible; EverythingHub/1.0)" },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return [];
  const xml = await response.text();
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 30).flatMap((match) => {
    const block = match[1];
    const title = tag(block, "title");
    const pageUrl = tag(block, "link");
    const description = tag(block, "description");
    const mediaTags = [...block.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi)].map((item) => item[0]);
    const parsed = mediaTags.map((raw) => {
      const values = attrs(raw);
      return { raw, type: values.type || "", url: values.url || "" };
    });
    const image = parsed.find((item) => item.type.startsWith("image/") || item.raw.toLowerCase().includes("thumbnail"));
    const video = parsed.find((item) => item.type.startsWith("video/"));
    const anyContent = parsed.find((item) => item.url.startsWith("http"));
    const thumbnailUrl = image?.url || "";
    const videoUrl = type === "video" ? (video?.url || "") : "";
    if (!title || !/^https?:\/\//i.test(pageUrl)) return [];
    if (type === "image" && !thumbnailUrl && !anyContent?.url) return [];
    return [{
      title, pageUrl,
      imageUrl: type === "image" ? (thumbnailUrl || anyContent?.url || "") : thumbnailUrl,
      videoUrl, thumbnailUrl,
      description: plain(description).slice(0, 320),
      mediaType: type,
      source: type === "video" ? "Bing Videos" : "Bing Images",
      license: null, licenseUrl: null, creator: null, credit: null,
      attributionRequired: null,
      usageRights: "Unverified — open the source page and check reuse terms",
    }];
  });
}

async function commons(query, type) {
  const params = new URLSearchParams({
    action: "query", generator: "search",
    gsrsearch: query + (type === "video" ? " filetype:video" : " filetype:bitmap"),
    gsrnamespace: "6", gsrlimit: "24", prop: "imageinfo",
    iiprop: "url|mime|extmetadata",
    iiextmetadatafilter: "Artist|Credit|LicenseShortName|LicenseUrl|AttributionRequired",
    iiurlwidth: "640", format: "json", origin: "*",
  });
  const response = await fetch("https://commons.wikimedia.org/w/api.php?" + params, {
    headers: { Accept: "application/json", "User-Agent": "EverythingHub/1.0 (https://github.com/rshure001/EverythingHub-Crawler; media discovery)" },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return [];
  const body = await response.json();
  const stopWords = new Set(["the","and","for","with","from","into","about","what","where","when","how","best","top","latest","new","fresh"]);
  const terms = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2 && !stopWords.has(word));
  return Object.values(body?.query?.pages || {}).flatMap((page) => {
    const info = page.imageinfo?.[0] || {};
    const url = info.url || "";
    const thumbnailUrl = info.thumburl || "";
    const ext = info.extmetadata || {};
    const meta = (key) => plain(ext[key]?.value || "");
    const license = meta("LicenseShortName");
    const rawLicenseUrl = String(ext.LicenseUrl?.value || "");
    const licenseUrlRaw = rawLicenseUrl.match(/href=["']([^"']+)["']/i)?.[1] || plain(rawLicenseUrl);
    const licenseUrl = licenseUrlRaw.replace(/^http:\/\//i, "https://");
    const creator = meta("Artist");
    const credit = meta("Credit");
    const attributionText = meta("AttributionRequired");
    const attributionRequired = attributionText ? attributionText.toLowerCase() === "true" : null;
    const isVideo = String(info.mime || "").startsWith("video/");
    if (!/^https?:\/\//i.test(url) || (type === "video" && !isVideo) || (type === "image" && isVideo)) return [];
    const title = String(page.title || "").replace(/^File:/, "");
    const titleWords = new Set(title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    if (terms.length && !terms.some((term) => titleWords.has(term))) return [];
    return [{
      title,
      pageUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_")),
      imageUrl: type === "image" ? (thumbnailUrl || url) : thumbnailUrl,
      videoUrl: type === "video" ? url : "",
      thumbnailUrl,
      description: "Wikimedia Commons",
      mediaType: type, source: "Wikimedia Commons",
      license: license || null,
      licenseUrl: licenseUrl.startsWith("http") ? licenseUrl : null,
      creator: creator || null, credit: credit || null,
      attributionRequired,
      usageRights: license ? "Review the linked license and attribution requirements before reuse" : "License metadata unavailable — verify the source page before reuse",
    }];
  });
}

async function internetArchiveVideos(query) {
  const params = new URLSearchParams();
  params.set("q", "mediatype:movies AND (" + query + ")");
  for (const field of ["identifier", "title", "description", "creator", "year"]) params.append("fl[]", field);
  params.set("rows", "24");
  params.set("page", "1");
  params.set("output", "json");
  const response = await fetch("https://archive.org/advancedsearch.php?" + params, {
    headers: { Accept: "application/json", "User-Agent": "EverythingHub/1.0 (media discovery)" },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return [];
  const body = await response.json();
  return (body?.response?.docs || []).flatMap((doc) => {
    const identifier = String(doc.identifier || "").trim();
    if (!identifier) return [];
    const pageUrl = "https://archive.org/details/" + encodeURIComponent(identifier);
    const title = plain(doc.title || identifier);
    const description = plain(doc.description || "").slice(0, 320);
    const stopWords = new Set(["the","and","for","with","from","into","about","what","where","when","how","best","top","latest","new","fresh"]);
    const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2 && !stopWords.has(term));
    const searchable = (title + " " + description).toLowerCase();
    if (terms.length && !terms.some((term) => searchable.includes(term))) return [];
    return [{
      title, pageUrl,
      imageUrl: "https://archive.org/services/img/" + encodeURIComponent(identifier),
      thumbnailUrl: "https://archive.org/services/img/" + encodeURIComponent(identifier),
      videoUrl: "",
      description,
      mediaType: "video",
      source: "Internet Archive",
      creator: plain(doc.creator || "") || null,
      credit: plain(doc.creator || "") || null,
      license: null, licenseUrl: null, attributionRequired: null,
      usageRights: "Rights vary by item; review the Internet Archive item page before reuse",
    }];
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", CACHE);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, accept");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "GET required" });
  const query = String(req.query?.q || "").trim().slice(0, 120);
  const type = req.query?.type === "video" ? "video" : "image";
  if (query.length < 2) return res.status(200).json({ query, type, results: [], count: 0 });
  const [bingResult, commonsResult, archiveResult] = await Promise.allSettled([bing(query, type), commons(query, type), type === "video" ? internetArchiveVideos(query) : Promise.resolve([])]);
  const bingResults = bingResult.status === "fulfilled" ? bingResult.value : [];
  const commonsResults = commonsResult.status === "fulfilled" ? commonsResult.value : [];
  const archiveResults = archiveResult.status === "fulfilled" ? archiveResult.value : [];
  const seen = new Set();
  const candidates = type === "video" ? [...archiveResults, ...commonsResults, ...bingResults] : [...commonsResults.slice(0, 8), ...bingResults, ...commonsResults.slice(8)];
  const results = candidates
    .filter((item) => {
      if (!item?.pageUrl || seen.has(item.pageUrl)) return false;
      seen.add(item.pageUrl);
      return true;
    }).slice(0, 24);
  const sources = new Set(results.map((item) => item.source));
  const provider = ["Internet Archive", "Wikimedia Commons", type === "video" ? "Bing Videos" : "Bing Images"].filter((name) => sources.has(name)).join(" + ") || null;
  return res.status(200).json({
    query, type, results, count: results.length, provider,
    independentOfSupabase: true,
    warning: results.length ? undefined : "Free media sources returned no results",
    usageNote: "Bing results are discovery links only; verify reuse rights. Wikimedia Commons results include available license and attribution metadata.",
  });
};
