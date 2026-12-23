import test from "node:test";
import assert from "node:assert/strict";
import { reviewArchiveCandidate } from "./rights-review.js";

const base = {
  original_url: "https://example.org/page",
  snapshot_url: "https://web.archive.org/web/20200101000000/https://example.org/page",
  source: "Internet Archive Wayback Machine",
  captured_at: "2020-01-01T00:00:00Z",
  rights_status: "verified",
  license_url: "https://example.org/license",
  attribution_required: true,
  attribution: "Example author",
  review_status: "approved",
  personal_data_detected: false
};

test("allows a fully documented, approved candidate into manual-import lane", () => {
  assert.deepEqual(reviewArchiveCandidate(base), {
    status: "eligible_for_manual_import",
    reasons: []
  });
});

test("holds candidates without verified license evidence", () => {
  const result = reviewArchiveCandidate({ ...base, rights_status: "unknown", license_url: "" });
  assert.equal(result.status, "held");
  assert.match(result.reasons[0], /License evidence/);
});

test("holds candidates that require privacy review", () => {
  const result = reviewArchiveCandidate({ ...base, personal_data_detected: true });
  assert.equal(result.status, "held");
  assert.match(result.reasons[0], /Privacy review/);
});

test("holds candidates missing required attribution", () => {
  const result = reviewArchiveCandidate({ ...base, attribution: " " });
  assert.equal(result.status, "held");
  assert.match(result.reasons[0], /attribution is missing/);
});

test("holds candidates until a human approves them", () => {
  const result = reviewArchiveCandidate({ ...base, review_status: "pending" });
  assert.equal(result.status, "held");
  assert.match(result.reasons[0], /human reviewer/);
});

test("rejects malformed or incomplete provenance metadata", () => {
  const result = reviewArchiveCandidate({ ...base, snapshot_url: "javascript:alert(1)", source: "" });
  assert.equal(result.status, "rejected");
  assert.equal(result.reasons.length, 2);
});
