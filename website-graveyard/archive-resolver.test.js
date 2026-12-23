"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("./archive-resolver.js");

const resolver = globalThis.EverythingHubArchiveResolver;

test("normalizes public HTTP URLs and removes fragments", () => {
  assert.equal(resolver.normalizeUrl("https://example.org/page#section"), "https://example.org/page");
});

test("rejects credentials and non-HTTP schemes", () => {
  assert.throws(() => resolver.normalizeUrl("https://user:pass@example.org/"), /Only public HTTP or HTTPS/);
  assert.throws(() => resolver.normalizeUrl("file:///etc/passwd"), /Only public HTTP or HTTPS/);
});

test("returns the closest available archived snapshot", async () => {
  let requested;
  const result = await resolver.lookup("https://example.org/old", {
    fetch: async (url, init) => {
      requested = { url, init };
      return {
        ok: true,
        json: async () => ({ archived_snapshots: { closest: {
          available: true,
          url: "https://web.archive.org/web/20200102030405/https://example.org/old",
          timestamp: "20200102030405"
        } } })
      };
    }
  });
  assert.equal(result.available, true);
  assert.equal(result.timestamp, "20200102030405");
  assert.match(result.snapshot_url, /^https:\/\/web\.archive\.org\//);
  assert.equal(requested.init.credentials, "omit");
  assert.equal(new URL(requested.url).searchParams.get("url"), "https://example.org/old");
});

test("reports a clean miss when no snapshot exists", async () => {
  const result = await resolver.lookup("https://example.org/missing", {
    fetch: async () => ({ ok: true, json: async () => ({ archived_snapshots: {} }) })
  });
  assert.equal(result.available, false);
  assert.equal(result.snapshot_url, null);
});

test("surfaces upstream HTTP failures", async () => {
  await assert.rejects(
    resolver.lookup("https://example.org/", { fetch: async () => ({ ok: false, status: 503 }) }),
    /HTTP 503/
  );
});
