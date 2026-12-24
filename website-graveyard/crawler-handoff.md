# Crawler handoff contract

This document defines the safe handoff from Website Graveyard to the existing
Everything Hub crawler. It is an integration contract, not a crawler change.
The crawler repository currently has a repository-size quota blocker, so this
contract stays in the website branch until the crawler can accept a normal
reviewed change.

## Metadata staging bridge

`crawler-review-bridge.js` converts Wayback, Arquivo.pt, and Common Crawl
lookup metadata into a normalized staging record. Its tests are in
`crawler-review-bridge.test.js`. The bridge validates public HTTP/HTTPS URLs,
normalizes capture timestamps, and deduplicates capture identities.

Every output remains `rights_status: unverified`, `review_status: pending`,
`staging_status: held_for_rights_review`, with both fetch and publication
authorization false. It does not download archive bodies, write to a crawler
queue, or grant permission. Common Crawl records retain WARC coordinates as
metadata and intentionally have no fabricated replay URL. This is a staging
adapter only; crawler-side acceptance still requires the review gates below.

## Reuse the crawler's existing gates

The crawler already has:
- `catalog_host_review_queue.py`: a metadata-only review backlog, not a fetch queue.
- `catalog_source_policy.py`: deny-by-default source terms, path allowlists,
  robots checks, same-origin redirect checks, pacing, and per-run budgets.
- `catalog_model.py`: normalized catalog and record contracts.
- `catalog_frontier.py`: candidate-only HTTPS landing-page seed planning.

Do not build a parallel crawler or bypass these controls.

## Candidate handoff fields

A Website Graveyard candidate may be converted to a crawler review candidate
only after it has:
- `original_url`: canonical public HTTPS URL of the original page.
- `snapshot_url`: public HTTPS archive snapshot URL.
- `source`: archive provider identifier.
- `captured_at`: capture timestamp in ISO 8601.
- `rights_status`: `verified` only when evidence has been checked.
- `license_url` or `permission_reference`: evidence for reuse rights.
- `attribution_required` and `attribution`: complete attribution metadata.
- `personal_data_detected`: privacy review signal.
- `review_status`: explicit human approval state.

A missing license or permission, privacy concern, missing required attribution,
or absent human approval remains held. A Wayback snapshot existing is not
evidence of permission to republish.

## Crawler-side acceptance rules

1. Preserve the original URL, snapshot URL, provider, and capture timestamp as
   provenance metadata. Never replace the original source with the archive URL.
2. Register the provider/host in `catalog-source-terms.json` only after terms
   and permitted paths are reviewed. Keep the registry's default policy deny.
3. Require metadata-only scope and explicit allowed metadata fields for any
   catalog landing-page discovery.
4. Recheck robots.txt and source policy at request time. The review queue is
   not fetch authorization.
5. Keep candidate data staged. Do not write archive page bodies or unlicensed
   media into the public index.
6. Deduplicate by canonical original URL plus capture identity; retain multiple
   captures as provenance rather than silently overwriting one.
7. Only publish metadata that passes source policy, rights, privacy, and
   attribution review.

## Explicitly out of scope

- Bulk downloading archived websites or WARC files.
- Re-publishing full page content or media without documented rights.
- Treating expired domains, dead sites, or missing owners as permission.
- Changing production crawler behavior, frontier state, DNS, or deployment
  configuration from this website-only branch.
