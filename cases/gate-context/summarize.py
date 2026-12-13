"""동결된 기대값으로 저장된 회차를 재집계한다. 모델을 호출하지 않는다."""
from collections import Counter
from pathlib import Path
import json

root = Path(__file__).resolve().parent
names = {'fidelity':'원문 충실도','coverage':'핵심 전달','clarity':'대본의 명료성'}
fields = list(names)
def read(path):
    return json.loads(path.read_text())
def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')
def totals():
    return {k:Counter() for k in [*fields, 'verdict', 'metadata']}
all_stats = {}
table = []
for folder in [root, root/'mixed', root/'partial']:
    spec = read(folder/'fixtures.json')
    manifest = read(folder/'manifest.json')
    assert manifest.get('finishedAt') and manifest['combinations'] == 3000
    for case in spec['cases']:
        full = set(case['expected']) == set(names)
        group = case['group']
        counters = [all_stats.setdefault(k, totals()) for k in ([group,'전체 기대 보유'] if full else [group])]
        def inc(field, metric, n=1):
            for bucket in counters:
                bucket[field][metric] += n
        rounds = []
        for num in range(1, spec['rounds']+1):
            raw = read(folder/'runs'/f"{case['id']}-{num}.json")
            data = raw.get('data', {})
            checks = {x['criterion']:x for x in data.get('checks',[])}
            verdict = data.get('verdict', {})
            inc('metadata','attempted')
            if not verdict or raw.get('http') != 200:
                inc('metadata','requestFailure')
                rounds.append({'error':raw.get('error') or str(data)})
                continue
            actual = {k:checks.get(n,{}).get('status') for k,n in names.items()}
            wrong = []
            expected = case['expected']
            for k, value in expected.items():
                inc(k,'total')
                if actual[k] == value:
                    inc(k,'matched')
                else:
                    wrong.append(k)
                    label = 'falsePass' if actual[k]=='충족' else 'falseFail' if actual[k]=='미충족' else 'unavailableOrReview'
                    inc(k,label)
            if not full and any(v=='미충족' for v in expected.values()):
                inc('metadata','partialKnownBlock')
                if verdict['result']=='통과': inc('metadata','partialFalsePass')
            expected_gate = None
            if full:
                blocks = [n for k,n in names.items() if expected[k]!='충족']
                expected_gate = '불통과' if blocks else '통과'
                inc('verdict','total')
                inc('verdict','expectedPass' if not blocks else 'expectedBlock')
                if expected_gate == verdict['result']:
                    inc('verdict','matched')
                else:
                    inc('verdict','falsePass' if verdict['result']=='통과' else 'falseBlock')
                if all(expected[k] is not None and actual[k] in ('충족','미충족') for k in names):
                    inc('verdict','definitiveTriples')
                    if expected_gate == verdict['result']: inc('verdict','matchedDefinitiveTriples')
                if any(expected[k] is not None and actual[k] is None for k in names):
                    inc('metadata','unexpectedNullRounds')
                if set(blocks)==set(verdict['blockedBy']):
                    inc('verdict','exactBlockers')
                elif expected_gate==verdict['result']:
                    inc('verdict','sameVerdictDifferentBlockers')
            computed = [name for k,name in names.items() if actual[k]!='충족']
            inc('metadata','runtimeRuleChecked')
            if verdict['blockedBy'] != computed or verdict['result'] != ('불통과' if computed else '통과'):
                inc('metadata','runtimeRuleError')
            rounds.append({'round':num,'actual':actual,'verdict':verdict['result'],'blockedBy':verdict['blockedBy'],
                           'wrongCriteria':wrong,'sameVerdict':expected_gate == verdict['result'] if full else None})
        if len(rounds)==3:
            inc('metadata','repeatCases')
            if all('verdict' in r for r in rounds):
                if len({r['verdict'] for r in rounds})==1: inc('metadata','stableVerdict')
                if len({tuple(r['actual'].values()) for r in rounds})==1: inc('metadata','stableThreeCriteria')
        table.append({'id':case['id'],'group':group,'expected':case['expected'],'rounds':rounds})
dump(root/'summary.json',{'metrics':all_stats,'cases':table})
for k,v in all_stats.items():
    print(k,{key:dict(value) for key,value in v.items()})
