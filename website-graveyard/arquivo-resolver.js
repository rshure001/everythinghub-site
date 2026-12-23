/* Everything Hub — Arquivo.pt public archive index resolver.
 * Metadata-only exact-URL lookup. Does not fetch archived page bodies.
 */
(function (root) {
  "use strict";
  const API = "https://arquivo.pt/wayback/cdx";
  const LIMIT = 5;

  function normalizeUrl(value) {
    let parsed;
    try { parsed = new URL(String(value || "").trim()); }
    catch (_) { throw new Error("Enter a valid public HTTP or HTTPS URL."); }
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("Only public HTTP or HTTPS URLs without credentials are supported.");
    }
    parsed.hash = "";
    return parsed.href;
  }

  async function lookup(value, options) {
    const url = normalizeUrl(value);
    const opts = options || {};
    const fetcher = opts.fetch || root.fetch;
    if (typeof fetcher !== "function") throw new Error("Fetch is unavailable in this browser.");
    const endpoint = new URL(API);
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("output", "json");
    endpoint.searchParams.set("limit", String(LIMIT));
    endpoint.searchParams.set("sort", "reverse");
    const controller = new AbortController();
    const timeout = root.setTimeout(() => controller.abort(), opts.timeoutMs || 15000);
    let response;
    try {
      response = await fetcher(endpoint.href, {
        method: "GET", credentials: "omit", redirect: "error",
        headers: { Accept: "application/x-ndjson, application/json" },
        signal: controller.signal
      });
      if (!response || !response.ok) {
        throw new Error("Arquivo.pt returned HTTP " + (response ? response.status : "unknown") + ".");
      }
      const body = await response.text();
      const captures = body.split(/\r?\n/).filter(Boolean).slice(0, LIMIT).flatMap(line => {
        let row;
        try { row = JSON.parse(line); } catch (_) { return []; }
        if (!row || row.url !== url || !/^\\d{4,14}$/.test(String(row.timestamp || ""))) return [];
        const timestamp = String(row.timestamp);
        return [{
          url, timestamp, status: String(row.status || ""),
          mime: String(row.mime || ""), digest: String(row.digest || ""),
          collection: String(row.collection || ""),
          replay_url: "https://arquivo.pt/wayback/" + timestamp + "/" + url,
          source: "Arquivo.pt"
        }];
      });
      return { available: captures.length > 0, original_url: url, captures, source: "Arquivo.pt" };
    } finally {
      root.clearTimeout(timeout);
    }
  }

  const api = Object.freeze({ lookup, normalizeUrl });
  if (typeof window !== "undefined") window.EverythingHubArquivoResolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
