import test from "node:test";
import assert from "node:assert/strict";
import { stageArchiveLookup } from "./crawler-review-bridge.js";

test("stages Wayback metadata as held and never authorizes fetching", () => {
  const rows = stageArchiveLookup("wayback", {
    available: true,
    original_url: "https://example.org/page#section",
    snapshot_url: "https://web.archive.org/web/20200102030405/https://example.org/page",
    timestamp: "20200102030405"
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].original_url, "https://example.org/page");
  assert.equal(rows[0].captured_at, "2020-01-02T03:04:05.000Z");
  assert.equal(rows[0].rights_status, "unverified");
  assert.equal(rows[0].staging_status, "held_for_rights_review");
  assert.equal(rows[0].fetch_authorized, false);
  assert.equal(rows[0].publication_authorized, false);
});

test("stages Arquivo.pt captures and removes duplicate capture identities", () => {
  const capture = {
    timestamp: "20210304050607",
    replay_url: "https://arquivo.pt/wayback/20210304050607/https://example.org/"
  };
  const rows = stageArchiveLookup("arquivo", {
    available: true,
    original_url: "https://example.org/",
    captures: [capture, capture]
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, "Arquivo.pt");
  assert.equal(rows[0].snapshot_url, capture.replay_url);
});

test("preserves Common Crawl WARC coordinates without inventing a replay URL", () => {
  const rows = stageArchiveLookup("commoncrawl", {
    available: true,
    original_url: "https://example.org/",
    collection: "CC-MAIN-2026-01",
    captures: [{
      timestamp: "20260102030405",
      filename: "crawl-data/CC-MAIN-2026-01/segments/example.warc.gz",
      offset: 12,
      length: 345,
      digest: "sha1:example"
    }]
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].snapshot_url, null);
  assert.equal(rows[0].capture_locator.offset, 12);
  assert.equal(rows[0].fetch_authorized, false);
});

test("rejects unsafe URLs and incomplete timestamps", () => {
  const rows = stageArchiveLookup("wayback", {
    available: true,
    original_url: "javascript:alert(1)",
    snapshot_url: "https://web.archive.org/web/20200101000000/https://example.org/",
    timestamp: "not-a-date"
  });
  assert.deepEqual(rows, []);
});

test("does not stage unavailable results or unknown providers", () => {
  assert.deepEqual(stageArchiveLookup("wayback", { available: false }), []);
  assert.throws(() => stageArchiveLookup("unknown", { available: true }), /Unsupported archive provider/);
});
