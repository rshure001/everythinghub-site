# Website Graveyard — Digital Salvage Inventory

**Purpose:** Recover useful, lawful, reusable material from abandoned, endangered, or historically archived websites and turn it into durable Everything Hub resources.

**Status:** Initial source inventory. This is a discovery and evaluation catalog—not a claim that source websites, proprietary code, or private databases have been copied.

## Salvage rules

1. Prefer source code and datasets with explicit open licenses.
2. Preserve original attribution, license text, source URL, capture date, and provenance.
3. Treat an inactive domain as a lead, not permission to take its code, brand, content, or user data.
4. Use public archives and published exports; respect robots.txt, terms, copyright, and privacy.
5. Store recovered material as immutable source snapshots; index extracted text separately.
6. Verify each candidate's current availability, license, integrity, and usefulness before integrating it.

## Priority source collections

| Source | What it provides | How Everything Hub can use it | Priority |
|---|---|---|---|
| [ArchiveTeam Projects](https://wiki.archiveteam.org/index.php/Projects) | A live project ledger of rescued, partially rescued, endangered, closing, offline, and lost sites. | Build a monitored source registry and identify recoverable public archives. | P0 |
| [IIPC Awesome Web Archiving](https://github.com/iipc/awesome-web-archiving) | Open-source acquisition, replay, search, discovery, WARC utilities, and public archive datasets. | Select self-hostable components for capture, replay, and archive search. | P0 |
| [Common Crawl](https://commoncrawl.org/) | Large public web crawls, WARC files, CDX indexes, and columnar indexes. | Seed discovery and broad web-index coverage without crawling every source from scratch. | P0 |
| [Common Crawl Index](https://index.commoncrawl.org/) | Searchable URL indexes for crawl collections. | Resolve historic URLs and discover archived page captures. | P0 |
| [Internet Archive Wayback Machine](https://web.archive.org/) | Historical snapshots of public web pages. | Check snapshot availability and link to the archive; reuse still requires rights review. | P0 |
| [Library of Congress Web Archives](https://www.loc.gov/web-archives/) | Thematic and event-based collections with URL search and a beta playback service. | Search by URL and link researchers to available captures; respect embargoes and onsite-only restrictions. | P1 |
| [UK Government Web Archive](https://webarchive.nationalarchives.gov.uk/) | Preserved UK government websites and URL-based replay. | Find historical public-service pages and government reference material. | P1 |
| [National Library of Australia — Web Archive](https://webarchive.nla.gov.au/) | Australian web history and archived collections. | Discover Australian public-interest and institutional web records. | P1 |
| [Common Crawl CDXJ Index](https://commoncrawl.org/cdxj-index) | Public URL/capture index across Common Crawl collections, including WARC coordinates and capture metadata. | Find independent historic captures and preserve index provenance; do not bulk-query the public index. | P0 |
| [Dead-Web Index](https://github.com/Crawlora-org/dead-web-index-data) | Reachability labels for a large domain set; listed as CC BY 4.0 in the IIPC catalog. | Prioritize dead/blocked/alive checks and find candidate domains for research. Preserve CC BY 4.0 attribution. | P1 |
| [Browsertrix](https://github.com/webrecorder/browsertrix) | Self-hostable browser-based web archiving. | Evaluate as an optional capture engine for JavaScript-heavy public pages. | P1 |
| [pywb](https://github.com/webrecorder/pywb) | Web archive replay and access tooling. | Evaluate for serving WARC captures inside a clearly labeled archive viewer. | P1 |
| [warcio](https://github.com/webrecorder/warcio) | Streaming WARC/ARC parsing and writing library. | Parse captures and extract metadata/text into the Everything Hub pipeline. | P1 |
| [Awesome Free Resources](https://github.com/sazardev/awesome-free-resources) | A curated collection of free and open resources, with category tags. | Discover reusable tools, datasets, and reference collections; validate each item's own license. | P2 |

## Initial salvage architecture

- **Lead registry:** source name, source URL, domain, status, last checked, archive availability, license, and confidence.
- **Capture resolver:** check live URL, Wayback availability, Common Crawl indexes, and known WARC/WACZ exports.
- **Rights gate:** record license and provenance before any content is imported or republished.
- **Extractor:** parse HTML and WARC records; retain canonical URL, title, timestamps, text, outgoing links, and content hash.
- **Deduplicator:** normalize URLs and compare content hashes before indexing.
- **Archive viewer:** show preserved snapshots as historical material, never imply that an archived site is currently operating.
- **Search integration:** index only permitted text/metadata and link users back to original archives.

## First implementation candidates

1. Add the ArchiveTeam project ledger as a periodically refreshed discovery feed (subject to its terms and available export).
2. Add Common Crawl index lookup as a URL-recovery source.
3. Add Wayback availability lookup as a fallback when a live page fails.
4. Prototype WARC parsing with warcio and archive replay with pywb.
5. Evaluate Browsertrix only if the existing Everything Hub crawler cannot capture a public page reliably.

## Acceptance checklist for every salvaged item

- [ ] Source and exact original URL recorded.
- [ ] Public availability and archive capture confirmed.
- [ ] License/permission checked and recorded.
- [ ] Attribution retained.
- [ ] No credentials, private records, or personal data imported.
- [ ] Content hash and capture timestamp stored.
- [ ] Duplicate check passed.
- [ ] Search/index integration tested separately from production.

## Source notes

The IIPC catalog distinguishes self-hostable open-source tools from hosted closed-source providers and lists public WARC/CDX datasets. ArchiveTeam's project ledger distinguishes rescued, partially rescued, endangered, offline, and lost sites. These status labels are discovery signals, not grants of reuse rights.


## Current finder behavior

The standalone finder checks three independent public archive indexes for a URL:
- Internet Archive Wayback availability API: returns a snapshot link and capture timestamp when available.
- Common Crawl CDXJ index: resolves the latest listed collection and requests a small, exact-URL result set. It displays capture timestamps and index references; it does not download WARC records or replay page bodies.
- Arquivo.pt CDX API: requests up to five exact-URL capture records and links to the archive replay. Arquivo.pt provides an additional archive perspective, with particularly strong coverage of Portuguese-language web history.

The finder also links to the UK Web Archive and Library of Congress Web Archives. The Library of Congress link is updated with the submitted URL and opens its documented beta URL-search endpoint; availability varies because of embargoes and permissions. The UK link remains a separate manual search destination. The former Memento Time Travel aggregator was discontinued in 2025; the Memento protocol documentation remains useful, but its old aggregator API is not treated as an active source.

The Common Crawl index is rate-limited and asks clients not to overload it. The finder makes one collection-list request and one exact-URL query per user-initiated lookup. Arquivo.pt lookups are likewise bounded to five exact-URL results. No batch mode is implemented. See the [Common Crawl CDXJ documentation](https://commoncrawl.org/cdxj-index) and [index server](https://index.commoncrawl.org/).

All results are discovery metadata only. They do not grant permission to republish content.
