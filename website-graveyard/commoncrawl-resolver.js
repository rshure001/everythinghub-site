(() => {
  "use strict";

  const COLLECTIONS_URL = "https://index.commoncrawl.org/collinfo.json";
  const MAX_RESULTS = 10;

  function normalizePublicUrl(value) {
    let parsed;
    try { parsed = new URL(value); } catch { throw new Error("Enter a valid public HTTP or HTTPS URL."); }
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("Only public HTTP or HTTPS URLs without credentials are supported.");
    }
    parsed.hash = "";
    return parsed.href;
  }

  async function fetchJson(url, fetchImpl, timeoutMs, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "omit",
        redirect: "error",
        signal: controller.signal
      });
      if (options.notFoundIsEmpty && response && response.status === 404) return "";
      if (!response.ok) throw new Error("Common Crawl returned HTTP " + response.status + ".");
      return await response.text();
    } finally {
      clearTimeout(timeout);
    }
  }

  function parseCaptures(text, originalUrl) {
    return text.split(/\r?\n/).filter(Boolean).map(line => {
      let item;
      try { item = JSON.parse(line); } catch { return null; }
      if (!item || typeof item !== "object" || item.url !== originalUrl) return null;
      const filename = typeof item.filename === "string" ? item.filename : "";
      const offset = Number(item.offset);
      const length = Number(item.length);
      if (!/^crawl-data\/[A-Za-z0-9._/-]+\.warc\.gz$/.test(filename) ||
          filename.split("/").includes("..") ||
          !Number.isSafeInteger(offset) || offset < 0 ||
          !Number.isSafeInteger(length) || length < 1) return null;
      return {
        url: item.url,
        timestamp: String(item.timestamp || ""),
        status: String(item.status || ""),
        mime: String(item["mime-detected"] || item.mime || ""),
        filename, offset, length,
        digest: String(item.digest || ""),
        source: "Common Crawl"
      };
    }).filter(Boolean);
  }

  async function lookup(value, options = {}) {
    const fetchImpl = options.fetch || globalThis.fetch;
    const timeoutMs = options.timeoutMs || 15000;
    if (typeof fetchImpl !== "function") throw new Error("Fetch is not available in this browser.");
    const originalUrl = normalizePublicUrl(value);
    const collectionsText = await fetchJson(COLLECTIONS_URL, fetchImpl, timeoutMs);
    let collections;
    try { collections = JSON.parse(collectionsText); } catch { throw new Error("Common Crawl returned an invalid collection list."); }
    if (!Array.isArray(collections) || !collections.length) {
      return { available: false, original_url: originalUrl, captures: [], source: "Common Crawl" };
    }
    const endpoint = collections[0] && collections[0]["cdx-api"];
    if (typeof endpoint !== "string" || !endpoint.startsWith("https://index.commoncrawl.org/")) {
      throw new Error("Common Crawl's latest index endpoint was not valid.");
    }
    const query = new URL(endpoint);
    query.searchParams.set("url", originalUrl);
    query.searchParams.set("output", "json");
    query.searchParams.set("limit", String(MAX_RESULTS));
    const capturesText = await fetchJson(query.href, fetchImpl, timeoutMs, { notFoundIsEmpty: true });
    const captures = parseCaptures(capturesText, originalUrl);
    return {
      available: captures.length > 0,
      original_url: originalUrl,
      collection: collections[0].id || "",
      captures,
      source: "Common Crawl"
    };
  }

  const api = { lookup, normalizePublicUrl, parseCaptures };
  if (typeof window !== "undefined") window.EverythingHubCommonCrawlResolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();