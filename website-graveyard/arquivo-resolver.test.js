"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const resolver = require("./arquivo-resolver.js");

test("normalizes public URL and strips fragments", () => {
  assert.equal(resolver.normalizeUrl("https://example.org/a#b"), "https://example.org/a");
});

test("rejects credentials and non-web protocols", () => {
  assert.throws(() => resolver.normalizeUrl("https://user:pass@example.org/"));
  assert.throws(() => resolver.normalizeUrl("file:///etc/passwd"));
});

test("queries exact URL with a small bounded result set and parses NDJSON", async () => {
  let requested;
  const rows = [
    { url: "https://example.org/", timestamp: "20261201010101", status: "200", mime: "text/html", collection: "EAWP" },
    { url: "https://other.example/", timestamp: "20261201010102" },
    { url: "https://example.org/", timestamp: "bad" }
  ];
  const result = await resolver.lookup("https://example.org/#top", {
    fetch: async (url, init) => {
      requested = { url, init };
      return { ok: true, text: async () => rows.map(JSON.stringify).join("\n") };
    }
  });
  const query = new URL(requested.url);
  assert.equal(query.searchParams.get("url"), "https://example.org/");
  assert.equal(query.searchParams.get("limit"), "5");
  assert.equal(query.searchParams.get("output"), "json");
  assert.equal(requested.init.credentials, "omit");
  assert.equal(result.available, true);
  assert.equal(result.captures.length, 1);
  assert.match(result.captures[0].replay_url, /^https:\/\/arquivo\.pt\/wayback\//);
});

test("returns a clean miss for an empty index response", async () => {
  const result = await resolver.lookup("https://example.org/", {
    fetch: async () => ({ ok: true, text: async () => "" })
  });
  assert.equal(result.available, false);
  assert.deepEqual(result.captures, []);
});

test("surfaces upstream failures", async () => {
  await assert.rejects(
    resolver.lookup("https://example.org/", { fetch: async () => ({ ok: false, status: 503 }) }),
    /HTTP 503/
  );
});
