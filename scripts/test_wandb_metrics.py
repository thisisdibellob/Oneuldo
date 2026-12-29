"""Local tests with made-up numbers; no network and no real experiment files."""

import copy
import importlib.util
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("wandb_metrics", Path(__file__).with_name("wandb_metrics.py"))
metrics = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(metrics)

SECRET = "비공개-원문"


def write_source(folder, analysis_records=9):
    keys = [f"{SECRET}-{i}" for i in range(9)]
    (folder / "manifest.json").write_text(json.dumps({"cases": [{"key": k, "sessionId": SECRET} for k in keys]}))
    common = {"calls": 2, "inputTokens": 100, "outputTokens": 10, "error": SECRET}
    case = {**common, "status": "READY", "modelSeconds": 1.26, "totalSeconds": 2.0, "judgments": ["FAILURE"], "referenceJudgments": ["FAILURE"]}
    total = {**common, "records": analysis_records, "ready": 9, "judgmentsMatchingReference": 9, "judgmentsCompared": 9, "modelSeconds": 11.3,
             "endToEndSeconds": 18.0, "validationRejections": 1, "cardSets": {SECRET: 1},
             "stages": {"관찰": {"calls": 1, "inputTokens": 50, "outputTokens": 5, "seconds": 1.0}}}
    analysis = {"summary": {"before": total, "before-repeat": {**total, "records": 3}},
                "cases": {"before": [{**case, "key": k} for k in keys[:analysis_records]]}}
    analysis["cases"]["before"][0]["judgments"] = None
    quest_case = {**common, "status": "READY", "modelSeconds": 1.0, "seconds": 3.0, "objectives": [{"label": SECRET}], "stoppedBy": SECRET}
    quest = {"summary": {"quest-q4": {**common, "records": 9, "ready": 9, "seconds": 27.0}},
             "cases": {"quest-q4": [{**quest_case, "key": k} for k in keys]}}
    (folder / "comparison.json").write_text(json.dumps(analysis))
    (folder / "comparison-quest.json").write_text(json.dumps(quest))
    (folder / "before").mkdir()
    (folder / "before/SOURCE_COMMIT").write_text("0123456789abcdef\n")
    for arm, name, version in (("before", "result.json", {"analysisVersion": "behavior-analysis-v1-test"}),
                               ("quest-q4", "quest-result.json", {"questVersion": "market-ai-quest-v2-test"})):
        (folder / "results" / arm / "one").mkdir(parents=True)
        (folder / "results" / arm / "one" / name).write_text(json.dumps({**version, "startedAt": "2026-11-16T17:19:10Z", "persona": SECRET}))
    for index, name in enumerate(("grading", "grading2"), 1):
        (folder / name).mkdir()
        marks = {k: index for k in metrics.SCORES}
        (folder / name / "summary.json").write_text(json.dumps({
            "byArm": {"quest-q4": {"n": 1, **marks}}, "scores": [{"arm": "quest-q4", "key": keys[0], "total": index, "note": SECRET}]}))


class WandbMetricsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)

    def test_only_numbers_and_public_labels_remain(self):
        write_source(self.folder)
        runs, skipped = metrics.build(self.folder)
        self.assertNotIn(SECRET, json.dumps(runs, ensure_ascii=False))
        self.assertEqual({"before-repeat": 3}, skipped)
        analysis, quest = runs
        self.assertEqual(("behavior-analysis-v1-test", "0123456789ab", "2026-11-16", "before"),
                         tuple(analysis["config"][k] for k in ("prompt_version", "base_commit", "run_date", "source_arm")))
        self.assertEqual([f"R{i}" for i in range(1, 10)], [r["record"] for r in analysis["rows"]])
        self.assertIsNone(analysis["rows"][0]["verdict_match"])
        self.assertEqual(1, quest["rows"][0]["goal_types"])
        self.assertEqual((1, 2), (quest["summary"]["grading1/total_of_25"], quest["summary"]["grading2/total_of_25"]))
        self.assertIsNone(quest["rows"][1]["grading1_total"])

    def test_incomplete_run_is_refused(self):
        write_source(self.folder, analysis_records=8)
        with self.assertRaisesRegex(ValueError, "9건"):
            metrics.build(self.folder)

    def test_text_or_unknown_fields_are_refused_everywhere(self):
        write_source(self.folder)
        runs, _ = metrics.build(self.folder)
        changes = [lambda r: r["summary"].update(note=1), lambda r: r["summary"].update(calls=SECRET),
                   lambda r: r["config"].update(step=SECRET), lambda r: r["config"].update(sessionId=1),
                   lambda r: r["config"].update(prompt_version=SECRET), lambda r: r["config"].update(run_date=SECRET),
                   lambda r: r["rows"][0].update(record=SECRET), lambda r: r["rows"][0].update(answer=1),
                   lambda r: r["rows"][0].update(calls=SECRET), lambda r: r.update(name=SECRET), lambda r: r.update(raw=SECRET)]
        for index, change in enumerate(changes):
            with self.subTest(index):
                bad = copy.deepcopy(runs)
                change(bad[0])
                with self.assertRaises(ValueError):
                    metrics.check(bad)

    def test_existing_run_is_found_and_other_errors_stop(self):
        def api(error=None):
            return SimpleNamespace(run=mock.Mock(side_effect=error))
        self.assertTrue(metrics.exists(api(), "a/b/c"))
        self.assertFalse(metrics.exists(api(RuntimeError("Could not find run <Run a/b/c (not found)>")), "a/b/c"))
        with self.assertRaisesRegex(RuntimeError, "timeout"):
            metrics.exists(api(RuntimeError("timeout")), "a/b/c")


if __name__ == "__main__":
    unittest.main()
