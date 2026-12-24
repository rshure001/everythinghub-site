import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

test("finder page contains both archive providers and valid inline JavaScript", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /archive-resolver\.js/);
  assert.match(html, /commoncrawl-resolver\.js/);
  assert.match(html, /arquivo-resolver/);
  assert.match(html, /webarchive\.org\.uk/);
  assert.match(html, /loc-archive-link/);
  assert.match(html, /webarchive-beta\.loc\.gov/);
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1])
    .filter(source => source.trim());
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new Script(scripts[0]));
});

test("Everything Hub homepage links to the Website Graveyard finder", () => {
  const homepage = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(homepage, /href=["']\/website-graveyard\/["']/);
  assert.match(homepage, /aria-label=["']Find archived websites["']/);
});
