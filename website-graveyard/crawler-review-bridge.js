/**
 * Website Graveyard -> crawler review staging bridge.
 *
 * Converts archive-index lookup metadata into a rights-held review record.
 * This module never fetches archive bodies, writes crawler queues, or grants
 * fetch/publication authorization. Common Crawl WARC coordinates are retained
 * as a locator only; they are not converted into a replay URL.
 */

function publicHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

function isoCaptureTime(value) {
  const raw = String(value || "").trim();
  if (/^\d{14}$/.test(raw)) {
    const iso = raw.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1-$2-$3T$4:$5:$6Z");
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const date = new Date(raw);
  return raw && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

function captureRows(provider, result) {
  if (!result || typeof result !== "object" || result.available !== true) return [];
  if (provider === "wayback") {
    return result.snapshot_url ? [{
      original_url: result.original_url,
      snapshot_url: result.snapshot_url,
      captured_at: result.timestamp,
      source: "Internet Archive Wayback Machine"
    }] : [];
  }
  if (provider === "arquivo") {
    return (Array.isArray(result.captures) ? result.captures : []).map(row => ({
      original_url: result.original_url,
      snapshot_url: row.replay_url,
      captured_at: row.timestamp,
      source: "Arquivo.pt"
    }));
  }
  if (provider === "commoncrawl") {
    return (Array.isArray(result.captures) ? result.captures : []).map(row => ({
      original_url: result.original_url,
      snapshot_url: null,
      captured_at: row.timestamp,
      source: "Common Crawl",
      capture_locator: {
        collection: result.collection || "",
        filename: row.filename || "",
        offset: row.offset,
        length: row.length,
        digest: row.digest || ""
      }
    }));
  }
  throw new Error("Unsupported archive provider.");
}

export function stageArchiveLookup(provider, result) {
  const rows = captureRows(provider, result);
  const staged = [];
  const seen = new Set();

  for (const row of rows) {
    const originalUrl = publicHttpUrl(row.original_url);
    const snapshotUrl = publicHttpUrl(row.snapshot_url);
    const capturedAt = isoCaptureTime(row.captured_at);
    if (!originalUrl || !capturedAt || (!snapshotUrl && !row.capture_locator)) continue;

    const locator = row.capture_locator || null;
    const identity = [row.source, originalUrl, capturedAt, snapshotUrl || JSON.stringify(locator)].join("|");
    if (seen.has(identity)) continue;
    seen.add(identity);

    staged.push({
      schema_version: 1,
      original_url: originalUrl,
      snapshot_url: snapshotUrl,
      source: row.source,
      captured_at: capturedAt,
      capture_locator: locator,
      rights_status: "unverified",
      license_url: null,
      permission_reference: null,
      attribution_required: null,
      attribution: null,
      personal_data_detected: null,
      review_status: "pending",
      staging_status: "held_for_rights_review",
      fetch_authorized: false,
      publication_authorized: false
    });
  }
  return staged;
}
