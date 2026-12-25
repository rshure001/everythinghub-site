#!/usr/bin/env python3
"""Convert Dead-Web Index JSONL into a rights-held Graveyard review CSV.

This is metadata intake only. It does not fetch domains, query archive providers,
download page bodies, write to a crawler queue, or authorize publication.
Requires: Python 3.10+; optional 'zstandard' package for .zst input.
"""
from __future__ import annotations
import argparse, csv, gzip, json, sys
from pathlib import Path

FIELDS = [
    "domain", "candidate_url", "outcome", "reason", "final_url",
    "parked", "park_vendor", "rank", "tld", "probe_mode", "probed_at",
    "dataset_run_id", "source_dataset", "rights_status", "review_status",
    "fetch_authorized", "publication_authorized",
]

def open_rows(path: Path):
    suffix = path.suffix.lower()
    if suffix == ".zst":
        try:
            import zstandard
        except ImportError as exc:
            raise SystemExit("For .zst input install zstandard, or supply decompressed .jsonl: pip install zstandard") from exc
        raw = path.open("rb")
        stream = zstandard.ZstdDecompressor().stream_reader(raw)
        import io
        return io.TextIOWrapper(stream, encoding="utf-8")
    if suffix == ".gz":
        return gzip.open(path, "rt", encoding="utf-8")
    return path.open("r", encoding="utf-8")

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("input", type=Path, help="Dead-Web Index JSONL, JSONL.GZ or JSONL.ZST chunk")
    ap.add_argument("-o", "--output", type=Path, default=Path("graveyard-review-candidates.csv"))
    ap.add_argument("--include-redirects", action="store_true", help="Also include redirect outcomes")
    ap.add_argument("--include-blocked", action="store_true", help="Include blocked outcomes as manual-review leads")
    ap.add_argument("--max-rows", type=int, default=0, help="Optional output cap; 0 means no cap")
    args = ap.parse_args()
    allowed = {"dead"}
    if args.include_redirects: allowed.add("redirect")
    if args.include_blocked: allowed.add("blocked")
    written = skipped = 0
    with open_rows(args.input) as src, args.output.open("w", newline="", encoding="utf-8") as dst:
        writer = csv.DictWriter(dst, fieldnames=FIELDS)
        writer.writeheader()
        for line_no, line in enumerate(src, 1):
            if not line.strip(): continue
            try: row = json.loads(line)
            except json.JSONDecodeError:
                skipped += 1
                continue
            outcome = str(row.get("outcome", "")).lower()
            domain = str(row.get("domain", "")).strip().lower()
            if outcome not in allowed or not domain or row.get("parked") is True:
                continue
            # Strict domain-only validation; reject URLs, paths, whitespace and credentials.
            if "/" in domain or "://" in domain or "@" in domain or any(ch.isspace() for ch in domain):
                skipped += 1
                continue
            scheme = str(row.get("scheme") or "https").lower()
            if scheme not in {"http", "https"}: scheme = "https"
            writer.writerow({
                "domain": domain,
                "candidate_url": f"{scheme}://{domain}/",
                "outcome": outcome,
                "reason": str(row.get("reason", "")),
                "final_url": str(row.get("final_url") or ""),
                "parked": "false",
                "park_vendor": str(row.get("park_vendor") or ""),
                "rank": row.get("rank", ""),
                "tld": str(row.get("tld", "")),
                "probe_mode": str(row.get("mode", "")),
                "probed_at": str(row.get("probed_at", "")),
                "dataset_run_id": str(row.get("run_id", "")),
                "source_dataset": "Crawlora Dead-Web Index (CC BY 4.0)",
                "rights_status": "unverified",
                "review_status": "pending",
                "fetch_authorized": "false",
                "publication_authorized": "false",
            })
            written += 1
            if args.max_rows and written >= args.max_rows: break
    print(f"Wrote {written} metadata-only review candidates to {args.output}; skipped malformed rows: {skipped}")
    print("No archive content was fetched. Rights and human review remain required.")

if __name__ == "__main__":
    main()
