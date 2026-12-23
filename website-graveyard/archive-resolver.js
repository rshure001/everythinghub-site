/* Everything Hub — public archive availability resolver.
 * Checks whether a public URL has a Wayback snapshot. It does not download,
 * republish, or imply permission to reuse archived material.
 */
(function (root) {
  "use strict";

  const API = "https://archive.org/wayback/available";

  function normalizeUrl(value) {
    let parsed;
    try { parsed = new URL(String(value || "").trim()); }
    catch (_) { throw new Error("Enter a valid public http:// or https:// URL."); }
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("Only public HTTP or HTTPS URLs are supported.");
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
    if (opts.timestamp) endpoint.searchParams.set("timestamp", String(opts.timestamp));
    const response = await fetcher(endpoint.href, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      headers: { "Accept": "application/json" }
    });
    if (!response || !response.ok) {
      throw new Error("Archive availability lookup failed (HTTP " + (response ? response.status : "unknown") + ").");
    }
    const payload = await response.json();
    const snapshot = payload && payload.archived_snapshots && payload.archived_snapshots.closest;
    if (!snapshot || !snapshot.available || !snapshot.url) {
      return { original_url: url, available: false, snapshot_url: null, timestamp: null, source: "Internet Archive Wayback Machine" };
    }
    const snapshotUrl = normalizeUrl(snapshot.url);
    return {
      original_url: url,
      available: true,
      snapshot_url: snapshotUrl,
      timestamp: String(snapshot.timestamp || ""),
      source: "Internet Archive Wayback Machine"
    };
  }

  root.EverythingHubArchiveResolver = Object.freeze({ normalizeUrl, lookup });
})(typeof globalThis !== "undefined" ? globalThis : this);
