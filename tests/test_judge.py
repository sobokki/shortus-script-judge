import copy
import json
import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError

from judge import check_duration, judge

CASES = Path(__file__).resolve().parents[1] / "cases" / "v0.1.0"


def load_case(name):
    return json.loads((CASES / f"{name}.json").read_text(), parse_float=Decimal)


class JudgeTests(unittest.TestCase):
    def test_duration_limits(self):
        for seconds, expected in (("29.9", "fail"), ("30", "pass"),
                                  ("45", "pass"), ("45.1", "fail")):
            with self.subTest(seconds=seconds):
                actual = check_duration([{"duration_seconds": Decimal(seconds)}])
                self.assertEqual(actual["status"], expected)

    def test_real_sample_offline(self):
        result = judge(load_case("shortus-001"), rules_only=True)
        self.assertEqual(result["checks"]["duration"]["seconds"], 21.1)
        self.assertEqual(result["checks"]["duration"]["status"], "fail")
        self.assertEqual(result["checks"]["fidelity"]["status"], "unknown")
        self.assertEqual(result["decision"], "보류")

    def test_missing_time(self):
        data = load_case("demo-pass")
        del data["sections"][0]["duration_seconds"]
        result = judge(data, rules_only=True)
        self.assertEqual(result["checks"]["duration"]["status"], "unknown")

    def test_boolean_duration_rejected(self):
        data = load_case("demo-pass")
        data["sections"][0]["duration_seconds"] = True
        with self.assertRaises(ValueError):
            judge(data, rules_only=True)

    @patch.dict("os.environ", {"OPENAI_API_KEY": "test", "SHORTUS_JUDGE_MODEL": "test"})
    @patch("judge.call_model")
    def test_semantic_status_and_evidence(self, call_model):
        data = load_case("demo-pass")
        good = {
            "status": "pass", "section": 1, "reason": "운영 시간 연장을 전달합니다.",
            "script_quote": "저녁 8시까지", "source_quote": "오후 6시에서 8시까지",
        }
        baseline = {
            "fidelity": good, "coverage": {**good, "status": "warn"},
            "flow": {**good, "source_quote": ""},
        }
        for changes, decision, fidelity in (
            ({}, "통과", "pass"),
            ({"status": "fail"}, "보류", "fail"),
            ({"status": "warn"}, "보류", "warn"),
            ({"source_quote": "원문에 없는 인용"}, "보류", "unknown"),
            ({"section": 0}, "보류", "unknown"),
        ):
            with self.subTest(changes=changes):
                findings = copy.deepcopy(baseline)
                findings["fidelity"].update(changes)
                call_model.return_value = findings, "test-snapshot"
                result = judge(data)
                self.assertEqual(result["decision"], decision)
                self.assertEqual(result["checks"]["fidelity"]["status"], fidelity)

    @patch.dict("os.environ", {"OPENAI_API_KEY": "test", "SHORTUS_JUDGE_MODEL": "test"})
    @patch("judge.call_model", side_effect=URLError("offline"))
    def test_model_failure_does_not_pass(self, _call_model):
        result = judge(load_case("demo-pass"))
        self.assertEqual(result["checks"]["duration"]["status"], "pass")
        self.assertEqual(result["checks"]["fidelity"]["status"], "unknown")
        self.assertEqual(result["decision"], "보류")
