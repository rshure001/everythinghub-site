import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("deadweb_intake.py")

class DeadWebIntakeTests(unittest.TestCase):
    def run_import(self, records, *flags):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sample.jsonl"
            output = Path(tmp) / "out.csv"
            source.write_text("".join(json.dumps(r) + "\\n" for r in records), encoding="utf-8")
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

    def test_rejects_url_like_domain(self):
        records = [{"domain":"https://bad.example/path","outcome":"dead","parked":False}]
        _, rows = self.run_import(records)
        self.assertEqual(rows, [])

if __name__ == "__main__":
    unittest.main()
