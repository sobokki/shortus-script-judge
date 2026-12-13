"""v7 원본만 읽어 첫 핵심의 대조 상태로 다시 집계한다. 모델 호출 없음."""

import json
from collections import Counter, defaultdict
from pathlib import Path

cases = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((cases / path).read_text())


records = []


def passed(statuses):
    return all(status == "충족" for status in statuses)


def record(group, id_, num, path, expected, row, other=None, wanted=None, error=None):
    items = row.get("items", []) if row else []
    first = next((x for x in items if x["id"] == "core-1"), None)
    old = row.get("status") if row else None
    new = (
        {"있음": "충족", "없음": "미충족", "의미 바뀜": "미충족"}[first["status"]]
        if first
        else ("검토 필요" if row and row.get("slots") else old)
    )
    gates = None
    if other is not None and wanted is not None and not error:
        gates = [
            passed([*wanted, expected]),
            passed([*other, old]),
            passed([*other, new]),
        ]
    records.append(
        dict(
            group=group,
            id=id_,
            round=num,
            path=str(path),
            expected=expected,
            v7=old,
            v8=new,
            primary=first and first["text"],
            primaryStatus=first and first["status"],
            gate=gates,
            ignored=[
                dict(id=x["id"], text=x["text"], status=x["status"])
                for x in items
                if x["id"] != "core-1"
                and x["status"] != "있음"
                and x["grade"] == "필수"
            ],
            error=error,
        )
    )


names = ["원문 충실도", "핵심 전달", "대본의 명료성"]


def statuses(data):
    return {c["criterion"]: c for c in data["checks"]}


def other_checks(data):
    items = statuses(data)
    return [items[n]["status"] for n in [names[0], names[2]]]


def wants(exp):
    return (
        [exp["fidelity"], exp["clarity"]]
        if {"fidelity", "clarity"} <= exp.keys()
        else None
    )


prior = {
    x["id"]: x
    for name in ["existing", "mutations"]
    for x in read(f"validation/{name}-runs.json")["results"]
}
for fx in read("coverage-core-one/fixtures.json")["cases"]:
    id_ = fx["id"]
    group = fx["group"]
    path = f"coverage-core-one/runs/{id_}.json"
    historic = prior.get(id_)
    if group == "quasi":
        historic = read(f"holdout/{id_}/baseline.json")
    elif group == "directed":
        historic = None
    for j, r in enumerate(read(path)["runs"]):
        orig = historic["runs"][j] if historic else {}
        data = orig.get("response") or orig.get("result")
        exp = historic["expected"] if historic else {}
        eligible = exp.get("fidelity") and exp.get("clarity")
        record(
            group if group in ["quasi", "directed"] else "original",
            id_,
            j + 1,
            path,
            fx["expected"],
            r["row"],
            other_checks(data) if eligible else None,
            wants(exp) if eligible else None,
        )
spec = {}
for folder in ["", "mixed/", "partial/"]:
    location = "gate-context/" + folder
    for fx in read(location + "fixtures.json")["cases"]:
        spec[fx["id"]] = fx
        for p in sorted((cases / location / "runs").glob(fx["id"] + "-*.json")):
            a = json.loads(p.read_text())
            data = a.get("data")
            e = fx["expected"]
            record(
                "D059-partial" if folder == "partial/" else "D059-full",
                fx["id"],
                a["round"],
                p.relative_to(cases),
                e.get("coverage"),
                statuses(data)[names[1]] if data else None,
                other_checks(data) if data else None,
                wants(e),
                a.get("error"),
            )
for p in sorted((cases / "gate-context/recheck").glob("*.json")):
    a = json.loads(p.read_text())
    e = spec[a["id"]]["expected"]
    data = a.get("data")
    record(
        "D059-recheck",
        a["id"],
        p.stem,
        p.relative_to(cases),
        e.get("coverage"),
        statuses(data)[names[1]] if data else None,
        other_checks(data) if data else None,
        wants(e),
        a.get("error"),
    )


def stats(rows, version):
    s = Counter()
    by_case = defaultdict(list)
    for r in rows:
        v = r[version]
        e = r["expected"]
        if r["error"]:
            s["httpError"] += 1
            continue
        if r["gate"] is not None:
            s["gateN"] += 1
            s["gateMatch"] += r["gate"][0] == r["gate"][1 if version == "v7" else 2]
        if v not in ["충족", "미충족"] or e not in ["충족", "미충족"]:
            s["notBinary"] += 1
            continue
        if e == "충족":
            by_case[r["id"]].append(v)
            s["goodN"] += 1
            s["passed"] += v == e
            s["falseFail"] += v != e
        else:
            s["badN"] += 1
            s["detected"] += v == e
            s["falsePass"] += v != e
    for vals in by_case.values():
        if len(vals) == 3:
            s["good3N"] += 1
            s["good3"] += all(v == "충족" for v in vals)
    return s


groups = {
    g: {v: stats([r for r in records if r["group"] == g], v) for v in ["v7", "v8"]}
    for g in dict.fromkeys(r["group"] for r in records)
}
out = cases / "coverage-primary" / "recount.json"
out.write_text(
    json.dumps(dict(groups=groups, records=records), ensure_ascii=False, indent=2)
    + "\n"
)
print(json.dumps(groups, ensure_ascii=False))
