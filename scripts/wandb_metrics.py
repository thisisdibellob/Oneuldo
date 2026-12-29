#!/usr/bin/env python3
"""Pick the numbers of a finished nine-record experiment, show them, and optionally send them to W&B.

Without --upload nothing opens a network connection. Play logs, prompts, answers, grading notes,
member/session IDs and original record names always stay in the experiment folder.

  python3 scripts/wandb_metrics.py                          # tables on screen
  python3 scripts/wandb_metrics.py --json <file>            # also save the exact payload
  uv run --no-project --with wandb==0.32.0 python scripts/wandb_metrics.py --upload
"""

import argparse
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT / "output/analysis-efficiency-20261115"
RECORDS = 9
PROJECT = "oneuldo-experiments"
# Recorded in the experiment's decisions.md: every listed run used this model and context size.
MODEL, CONTEXT_TOKENS = "qwen3.6:27b-q4_K_M", 32768
RERUN_RECORDS = {"step2": 2}  # two rows were measured again (arm step2w)

# (source arm, public run name, what the step changed)
ANALYSIS = [
    ("before", "analysis-0-before", "수정 전"),
    ("after", "analysis-1-cards", "카드·크기 확인"),
    ("step2", "analysis-2-observation-input", "관찰 입력 줄이기"),
    ("step3", "analysis-3-light-repair", "고치기 가볍게"),
    ("step4", "analysis-4-prompt-dedup", "프롬프트 중복 제거"),
    ("step7", "analysis-5-subject-repair", "주체 지적 고치기 연결"),
]
QUEST = [
    ("quest-base", "quest-00-before", "수정 전"),
    ("quest-q1", "quest-01-program-format", "형식·계산을 프로그램으로 (첫 시도)"),
    ("quest-q1b", "quest-01b-program-format", "형식·계산을 프로그램으로"),
    ("quest-q2b", "quest-02b-cards", "카드 사용"),
    ("quest-q3", "quest-03-purpose-code", "목적 코드 유지"),
    ("quest-q4", "quest-04-layout-format", "배치 선택 형식"),
    ("quest-q5", "quest-05-no-cards", "카드 빼기"),
    ("quest-q6", "quest-06-route-values", "경로 계산값"),
    ("quest-q7", "quest-07-design-retry", "설계 재시도"),
    ("quest-q8", "quest-08-action-counts", "행동 횟수"),
    ("quest-q9", "quest-09-change-reason", "변경 이유 안내"),
    ("quest-q10", "quest-10-final", "최종 조합"),
]
STAGES = {"관찰": "observation", "최종 분석·검토": "final", "고치기": "repair", "독립 검토": "review",
          "프로필": "profile", "프로필 고치기": "profile_repair", "프로필 기타": "profile_other"}
SCORES = {"evidenceAccuracy": "evidence_accuracy", "difficultyFit": "difficulty_fit", "testHelp": "test_help",
          "achievable": "achievable", "clarity": "clarity", "total": "total_of_25"}

# Only these names may leave. A new field must be added here on purpose.
SUMMARY_KEYS = {"records", "ready", "verdict_match", "verdict_compared", "calls", "input_tokens", "output_tokens",
                "model_seconds", "total_seconds", "validation_rejections"}
SUMMARY_KEYS |= {f"stage/{s}/{m}" for s in STAGES.values() for m in ("calls", "input_tokens", "seconds")}
SUMMARY_KEYS |= {f"grading{g}/{m}" for g in (1, 2) for m in ("graded", *SCORES.values())}
ROW_KEYS = {"record", "ready", "verdict_match", "calls", "input_tokens", "output_tokens", "model_seconds",
            "total_seconds", "goal_types", "grading1_total", "grading2_total"}
CONFIG_KEYS = {"experiment", "kind", "step", "records", "grader", "verdict_reference", "model", "context_tokens",
               "source_arm", "base_commit", "prompt_version", "run_date", "repeat", "rerun_records"}
CONFIG_PATTERNS = {"base_commit": r"[0-9a-f]{12}", "run_date": r"20\d\d-\d\d-\d\d",
                   "prompt_version": r"(behavior-analysis|market-ai-quest)-v\d+[a-z0-9-]{0,60}"}
CONFIG_VALUES = {"nine-record-2026-11", "analysis", "quest", "claude-1-blind", "earlier-ai-analysis-2026-10"}
CONFIG_VALUES |= {MODEL} | {value for arm, _, step in ANALYSIS + QUEST for value in (arm, step)}
RUN_NAMES = {name for _, name, _ in ANALYSIS + QUEST}


def number(value):
    return round(value, 1) if isinstance(value, float) else value


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def conditions(source, arm, kind):
    """What is needed to repeat the run. The code itself is the arm's snapshot folder on top of base_commit."""
    name = "result.json" if kind == "analysis" else "quest-result.json"
    results = [read(path) for path in sorted((source / "results" / arm).glob(f"*/{name}"))]
    versions = {r["analysisVersion" if kind == "analysis" else "questVersion"] for r in results}
    if len(versions) != 1:
        raise ValueError(f"프롬프트 버전이 하나로 정해지지 않아요: {arm}")
    return {"experiment": "nine-record-2026-11", "kind": kind, "model": MODEL, "context_tokens": CONTEXT_TOKENS,
            "source_arm": arm, "base_commit": (source / "before/SOURCE_COMMIT").read_text().strip()[:12],
            "prompt_version": versions.pop(), "run_date": min(r["startedAt"] for r in results)[:10],
            "repeat": 1, "rerun_records": RERUN_RECORDS.get(arm, 0)}


def grades(source):
    """Two gradings used different material, so their scores never share a name."""
    result = {}
    for index, folder in ((1, "grading"), (2, "grading2")):
        path = source / folder / "summary.json"
        if path.exists():
            data = read(path)
            result[index] = (data["byArm"], {(s["arm"], s["key"]): s["total"] for s in data["scores"]})
    return result


def analysis_run(source, arm, name, step, data, labels):
    total = data["summary"][arm]
    summary = {"records": total["records"], "ready": total["ready"],
               "verdict_match": total["judgmentsMatchingReference"], "verdict_compared": total["judgmentsCompared"],
               "calls": total["calls"], "input_tokens": total["inputTokens"], "output_tokens": total["outputTokens"],
               "model_seconds": total["modelSeconds"], "total_seconds": total["endToEndSeconds"],
               "validation_rejections": total["validationRejections"]}
    for stage, cell in total["stages"].items():
        for field, target in (("calls", "calls"), ("inputTokens", "input_tokens"), ("seconds", "seconds")):
            summary[f"stage/{STAGES[stage]}/{target}"] = number(cell[field])
    rows = []
    for case in data["cases"][arm]:
        known = case["judgments"] is not None and case["referenceJudgments"] is not None
        rows.append({"record": labels[case["key"]], "ready": case["status"] == "READY",
                     "verdict_match": case["judgments"] == case["referenceJudgments"] if known else None,
                     "calls": case["calls"], "input_tokens": case["inputTokens"], "output_tokens": case["outputTokens"],
                     "model_seconds": number(case["modelSeconds"]), "total_seconds": number(case["totalSeconds"])})
    config = {**conditions(source, arm, "analysis"), "step": step, "records": total["records"],
              "verdict_reference": "earlier-ai-analysis-2026-10"}
    return {"name": name, "config": config, "summary": summary, "rows": rows}


def quest_run(source, arm, name, step, data, labels, graded):
    total = data["summary"][arm]
    cases = data["cases"][arm]
    summary = {"records": total["records"], "ready": total["ready"], "calls": total["calls"],
               "input_tokens": total["inputTokens"], "output_tokens": total["outputTokens"],
               "model_seconds": number(float(sum(c["modelSeconds"] for c in cases))), "total_seconds": total["seconds"]}
    config = {**conditions(source, arm, "quest"), "step": step, "records": total["records"]}
    for index, (arms, _) in graded.items():
        if arm in arms:
            config["grader"] = "claude-1-blind"
            summary[f"grading{index}/graded"] = arms[arm]["n"]
            for field, target in SCORES.items():
                summary[f"grading{index}/{target}"] = arms[arm][field]
    rows = []
    for case in cases:
        goals = case["objectives"]
        row = {"record": labels[case["key"]], "ready": case["status"] == "READY", "calls": case["calls"],
               "input_tokens": case["inputTokens"], "output_tokens": case["outputTokens"],
               "model_seconds": number(case["modelSeconds"]), "total_seconds": number(case["seconds"]),
               "goal_types": len(goals) if isinstance(goals, list) else goals}
        for index, (_, totals) in graded.items():
            row[f"grading{index}_total"] = totals.get((arm, case["key"]))
        rows.append(row)
    return {"name": name, "config": config, "summary": summary, "rows": rows}


def build(source):
    source = Path(source)
    labels = {case["key"]: f"R{i}" for i, case in enumerate(read(source / "manifest.json")["cases"], 1)}
    analysis, quest, graded = read(source / "comparison.json"), read(source / "comparison-quest.json"), grades(source)
    runs = [analysis_run(source, arm, name, step, analysis, labels) for arm, name, step in ANALYSIS if arm in analysis["summary"]]
    runs += [quest_run(source, arm, name, step, quest, labels, graded) for arm, name, step in QUEST if arm in quest["summary"]]
    known = {arm for arm, _, _ in ANALYSIS + QUEST}
    skipped = {arm: value["records"] for data in (analysis, quest) for arm, value in data["summary"].items() if arm not in known}
    check(runs)
    return runs, skipped


def check(runs):
    """Stop instead of dropping silently: anything not listed above must not be sent."""
    def numeric(value):
        return isinstance(value, (int, float)) and not isinstance(value, bool)

    for run in runs:
        if set(run) != {"name", "config", "summary", "rows"} or run["name"] not in RUN_NAMES:
            raise ValueError("허용하지 않은 실험 이름이나 구조예요")
        for key, value in run["config"].items():
            text_ok = isinstance(value, str) and (re.fullmatch(CONFIG_PATTERNS[key], value) if key in CONFIG_PATTERNS else value in CONFIG_VALUES)
            if key not in CONFIG_KEYS or not (text_ok if isinstance(value, str) else numeric(value)):
                raise ValueError(f"허용하지 않은 설정값이에요: {key}")
        for key, value in run["summary"].items():
            if key not in SUMMARY_KEYS or not numeric(value):
                raise ValueError(f"허용하지 않은 지표예요: {key}")
        if run["summary"]["records"] != RECORDS or len(run["rows"]) != RECORDS:
            raise ValueError(f"9건을 다 돌지 않은 실험이에요: {run['name']}")
        for row in run["rows"]:
            for key, value in row.items():
                allowed = (bool(re.fullmatch(r"R[1-9]", str(value))) if key == "record" else value is None
                           or (isinstance(value, bool) if key in ("ready", "verdict_match") else numeric(value)))
                if key not in ROW_KEYS or not allowed:
                    raise ValueError(f"허용하지 않은 기록별 값이에요: {key}")


def show(runs, skipped):
    print("W&B로 보낼 내용\n")
    print("[분석]  실험 | 완료 | 판정 일치 | 호출 | 읽은 토큰 | AI 시간(초) | 바꾼 것")
    for run in runs:
        s, c = run["summary"], run["config"]
        if c["kind"] == "analysis":
            print(f"{run['name']} | {s['ready']}/9 | {s['verdict_match']}/{s['verdict_compared']} | {s['calls']} | "
                  f"{s['input_tokens']:,} | {s['model_seconds']:,.0f} | {c['step']}")
    print("\n[퀘스트]  실험 | 완료 | 호출 | 읽은 토큰 | 전체 시간(초) | 1차 채점 | 2차 채점 | 바꾼 것")
    for run in runs:
        s, c = run["summary"], run["config"]
        if c["kind"] == "quest":
            marks = [f"{s[f'grading{g}/total_of_25']} ({s[f'grading{g}/graded']}개)" if f"grading{g}/graded" in s else "-" for g in (1, 2)]
            print(f"{run['name']} | {s['ready']}/9 | {s['calls']} | {s['input_tokens']:,} | {s['total_seconds']:,.0f} | "
                  f"{marks[0]} | {marks[1]} | {c['step']}")
    print(f"\n실험 {len(runs)}개, 기록별 줄 {sum(len(r['rows']) for r in runs)}개, "
          f"크기 {len(json.dumps(runs, ensure_ascii=False).encode()) / 1024:.0f}KB")
    if skipped:
        print("뺀 실험: " + ", ".join(f"{arm}({n}건)" for arm, n in skipped.items()))


def settings(wandb):
    """W&B normally also collects these; none of them is needed for comparing numbers."""
    return wandb.Settings(console="off", save_code=False, disable_code=True, disable_git=True, disable_job_creation=True,
                          x_disable_stats=True, x_disable_meta=True, x_disable_machine_info=True,
                          host="not-recorded", program="wandb_metrics.py", silent=True)


def private_space(wandb):
    """Create the project as private, or stop when it is visible beyond its members."""
    from wandb.apis._generated import CREATE_PROJECT_GQL, UpsertModelInput
    api = wandb.Api(timeout=30)
    entity = api.default_entity
    if PROJECT not in {p.name for p in api.projects(entity)}:
        api._service_api.execute_graphql(CREATE_PROJECT_GQL, {"input": UpsertModelInput(
            name=PROJECT, entity_name=entity, access="PRIVATE").model_dump()})
    found = api._service_api.execute_graphql(
        "query P($e: String!, $p: String!) { project(name: $p, entityName: $e) { access } entity(name: $e) { memberCount } }",
        {"e": entity, "p": PROJECT})
    if found["project"]["access"] != "PRIVATE":
        raise SystemExit(f"비공개 프로젝트가 아니라서 멈췄어요: {found['project']['access']}")
    print(f"공개 범위: 비공개, 이 공간의 구성원: {found['entity']['memberCount']}명")
    return api, entity


def send(wandb, run, entity, mode, folder):
    check([run])
    with wandb.init(project=PROJECT, entity=entity, id=run["name"], name=run["name"], group=run["config"]["kind"],
                    config=run["config"], mode=mode, dir=folder, settings=settings(wandb)) as active:
        columns = list(run["rows"][0])
        active.log({"records_table": wandb.Table(columns=columns, data=[[row[c] for c in columns] for row in run["rows"]])})
        active.summary.update(run["summary"])


def exists(api, path):
    """Ask for the run itself: the project's run list can lag behind an upload."""
    try:
        api.run(path)
        return True
    except Exception as error:  # W&B reports a missing run and a lost connection with the same type
        if "could not find run" in str(error).lower():
            return False
        raise


def upload(runs):
    with tempfile.TemporaryDirectory() as folder:
        # The default staging folder is under the home folder, whose path contains the user's name.
        os.environ.update(WANDB_DATA_DIR=folder, WANDB_CACHE_DIR=folder)
        import wandb
        api, entity = private_space(wandb)
        for run in runs:
            if exists(api, f"{entity}/{PROJECT}/{run['name']}"):
                print("이미 있어서 건너뜀:", run["name"])
                continue
            send(wandb, run, entity, "online", folder)
            print("올림:", run["name"])
        print("주소:", api.project(PROJECT, entity).url)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", nargs="?", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--json", type=Path, help="보낼 내용을 그대로 저장할 파일")
    parser.add_argument("--upload", action="store_true", help="숫자만 W&B 비공개 프로젝트에 올리기")
    args = parser.parse_args()
    runs, skipped = build(args.source)
    show(runs, skipped)
    if args.json:
        args.json.write_text(json.dumps(runs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"저장: {args.json}")
    if args.upload:
        upload(runs)


if __name__ == "__main__":
    main()
