# Dead-Web Index intake for Website Graveyard

This branch adds a safe, local intake adapter for the public Crawlora Dead-Web
Index. It converts one downloaded JSONL/JSONL.GZ/JSONL.ZST chunk into a
metadata-only CSV for review. It does not query archive providers or fetch
any website.

## Dataset facts

The public dataset manifest identifies run `top10m-20260615`, with two
10-million-domain probe arms (polite and reachability), split into ten
compressed chunks per arm. Use the published manifest and SHA-256 values to
select and verify a chunk. The dataset summary is a snapshot, not a live
availability check.

Repository: https://github.com/Crawlora-org/dead-web-index-data
License: CC BY 4.0. Preserve attribution when redistributing derived records.

## Run locally

```bash
python website-graveyard/deadweb_intake.py data/polite.part-01.jsonl.zst --output graveyard-review-candidates.csv --max-rows 5000
```

For compressed Zstandard input install the optional dependency:

```bash
python -m pip install zstandard
```

The script accepts dead outcomes by default and excludes parked domains.
Optional flags:
- `--include-redirects`: include redirects for manual destination review.
- `--include-blocked`: include blocked records, clearly marked for review.
- `--max-rows N`: cap output size for an initial pilot.

## Review contract

Every output row is marked:
- `rights_status=unverified`
- `review_status=pending`
- `fetch_authorized=false`
- `publication_authorized=false`

These records are leads only. A dead/blocked label does not establish that
an archived page exists, that its content may be reused, or that a domain
is available. The next stage must check archive availability and source
rights using the existing Graveyard resolver and crawler review gates.
Do not bulk-fetch archive bodies or publish unreviewed content.

## Integration boundary

This adapter belongs to the existing `website-graveyard` directory in
`rshure001/everythinghub-site`. It does not alter the live site, production
crawler, DNS, AppDeploy resources, or Vercel deployment.
