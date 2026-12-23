import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { lookup, normalizePublicUrl, parseCaptures } = require("./commoncrawl-resolver.js");

const original = "https://example.org/page";
const capture = {
  url: original,
  timestamp: "20261201010101",
  status: "200",
  mime: "text/html",
  filename: "crawl-data/CC-MAIN-2026-50/segments/123/warc/part-00001.warc.gz",
  offset: "100",
  length: "250",
  digest: "abc"
};

test("normalizes public URL and removes fragment", () => {
  assert.equal(normalizePublicUrl("https://example.org/page#section"), original);
});

test("rejects credentials and non-web schemes", () => {
  assert.throws(() => normalizePublicUrl("https://user:pass@example.org/"));
  assert.throws(() => normalizePublicUrl("file:///etc/passwd"));
});

test("parses only exact URL captures with safe WARC coordinates", () => {
  const rows = parseCaptures(
    [JSON.stringify(capture), JSON.stringify({ ...capture, url: "https://other.example/" }),
     JSON.stringify({ ...capture, offset: "-1" }),
     JSON.stringify({ ...capture, filename: "crawl-data/../secret.warc.gz" })].join("\n"),
    original
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].offset, 100);
  assert.equal(rows[0].length, 250);
});

test("queries the latest collection and returns capture metadata", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (url === "https://index.commoncrawl.org/collinfo.json") {
      return { ok: true, text: async () => JSON.stringify([
        { id: "CC-MAIN-2026-50", "cdx-api": "https://index.commoncrawl.org/CC-MAIN-2026-50-index" }
      ]) };
    }
    return { ok: true, text: async () => JSON.stringify(capture) };
  };
  const result = await lookup(original, { fetch: fakeFetch });
  assert.equal(result.available, true);
  assert.equal(result.collection, "CC-MAIN-2026-50");
  assert.equal(result.captures.length, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.credentials, "omit");
  assert.equal(new URL(calls[1].url).searchParams.get("limit"), "10");
});

test("reports no captures cleanly", async () => {
  const fakeFetch = async url => url.endsWith("collinfo.json")
    ? { ok: true, text: async () => JSON.stringify([{ id: "CC-MAIN-X", "cdx-api": "https://index.commoncrawl.org/CC-MAIN-X-index" }]) }
    : { ok: true, text: async () => "" };
  const result = await lookup(original, { fetch: fakeFetch });
  assert.equal(result.available, false);
  assert.deepEqual(result.captures, []);
});

test("treats a 404 from an exact URL query as no capture", async () => {\n  const fakeFetch = async url => url.endsWith("collinfo.json")\n    ? { ok: true, text: async () => JSON.stringify([{ id: "CC-MAIN-X", "cdx-api": "https://index.commoncrawl.org/CC-MAIN-X-index" }]) }\n    : { ok: false, status: 404, text: async () => "" };\n  const result = await lookup(original, { fetch: fakeFetch });\n  assert.equal(result.available, false);\n  assert.deepEqual(result.captures, []);\n});\n\ntest("surfaces upstream errors without silently treating them as misses", async () => {
  await assert.rejects(
    () => lookup(original, { fetch: async () => ({ ok: false, status: 503 }) }),
    /HTTP 503/
  );
});
