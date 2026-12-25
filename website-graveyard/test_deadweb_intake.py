import csv
import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("deadweb_intake.py")

class DeadWebIntakeTests(unittest.TestCase):
    def run_import(self, records, *flags, compressed=False):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / ("sample.jsonl.gz" if compressed else "sample.jsonl")
            output = Path(tmp) / "out.csv"
            payload = "".join((json.dumps(r) if not isinstance(r, str) else r) + "\n" for r in records)
            if compressed:
                with gzip.open(source, "wt", encoding="utf-8") as handle:
                    handle.write(payload)
            else:
                source.write_text(payload, encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(SCRIPT), str(source), "--output", str(output), *flags],
                capture_output=True, text=True, check=True,
            )
            with output.open(newline="", encoding="utf-8") as handle:
                rows = list(csv.DictReader(handle))
            return result.stdout, rows

    def test_only_dead_nonparked_records_by_default(self):
        records = [
            {"domain":"dead.example","outcome":"dead","reason":"dns_failed","scheme":"https","parked":False,"run_id":"test-run"},
            {"domain":"blocked.example","outcome":"blocked","parked":False},
            {"domain":"parked.example","outcome":"dead","parked":True},
            {"domain":"alive.example","outcome":"alive","parked":False},
        ]
        _, rows = self.run_import(records)
        self.assertEqual([r["domain"] for r in rows], ["dead.example"])
        self.assertEqual(rows[0]["rights_status"], "unverified")
        self.assertEqual(rows[0]["review_status"], "pending")
        self.assertEqual(rows[0]["fetch_authorized"], "false")
        self.assertEqual(rows[0]["publication_authorized"], "false")

    def test_optional_blocked_and_redirects(self):
        records = [
            {"domain":"blocked.example","outcome":"blocked","parked":False},
            {"domain":"redirect.example","outcome":"redirect","parked":False},
        ]
        _, rows = self.run_import(records, "--include-blocked", "--include-redirects")
        self.assertEqual({r["domain"] for r in rows}, {"blocked.example", "redirect.example"})

    def test_max_rows_caps_output(self):
        records = [{"domain":f"d{i}.example","outcome":"dead","parked":False} for i in range(4)]
        _, rows = self.run_import(records, "--max-rows", "2")
        self.assertEqual(len(rows), 2)

    def test_rejects_invalid_domains_and_non_object_json(self):
        records = [
            {"domain":"https://bad.example/path","outcome":"dead"},
            {"domain":"bad..example","outcome":"dead"},
            {"domain":"-bad.example","outcome":"dead"},
            ["not", "an", "object"],
        ]
        stdout, rows = self.run_import(records)
        self.assertEqual(rows, [])
        self.assertIn("skipped malformed rows: 4", stdout)

    def test_gzip_input(self):
        _, rows = self.run_import(
            [{"domain":"compressed.example","outcome":"dead","parked":False}],
            compressed=True,
        )
        self.assertEqual([r["domain"] for r in rows], ["compressed.example"])

    def test_negative_max_rows_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sample.jsonl"
            source.write_text("", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(SCRIPT), str(source), "--max-rows", "-1"],
                capture_output=True, text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("--max-rows must be zero", result.stderr)

if __name__ == "__main__":
    unittest.main()
