"""Summarize recorded observations only. Exit status and visual gates remain distinct."""
import collections
import json
from pathlib import Path
import statistics
import tarfile

root = Path(__file__).resolve().parents[1]
reports = root/'reports'
runs = {}
for manifest in root.glob('*/sites/manifest.json'):
    for record in json.loads(manifest.read_text()):
        name = record['run']
        if name in runs:
            raise ValueError(f'duplicate {name}')
        runs[name] = record, manifest.parent
performance = {entry['run']: entry for entry in map(json.loads,(reports/'lighthouse.jsonl').read_text().splitlines())}
print('# Public evidence inventory\n')
print('Times are generation seconds. Cumulative CLI input includes cache hits. KB is decimal HTML size. Perf is the Lighthouse performance score on a local response. Journey counts are script completions only. M indicates a manual observation, R a selector or assertion requiring review. Axe lists initial and captured-state violations. A dash means none reported, not WCAG conformance. Missing evidence is UNVERIFIED.\n')
print('|Run|Seconds|Input|Cached|Output|KB|Perf|Journey|Scroll excess|Axe|\n|---|---|---|---|---|---|---|---|---|---|')
for name,(row,directory) in sorted(runs.items()):
    usage=row.get('usage') or {}
    status = collections.Counter()
    axe=set()
    excess=[]
    with tarfile.open(directory/(name+'.tar.gz')) as archive:
        size=archive.getmember(name+'/index.html').size / 1000 if name+'/index.html' in archive.getnames() else 0
    for width,obs in row['observations'].items():
        status[{'completed probes':'probes','manual review':'M','review':'R'}.get(obs['journey'],'UNVERIFIED')]+=1
        if obs['overflow']:excess.append(f"{width} +{obs['overflow']}")
        for key in ('axe','stateAxe'):
            if obs[key] is None:
                axe.add('UNVERIFIED')
            else:
                axe.update(obs[key])
    score=performance.get(name,{}).get('scores',{}).get('performance')
    cells=[name,row['seconds'],usage.get('input_tokens'),usage.get('cached_input_tokens'),usage.get('output_tokens'),
           f'{size:.1f}' if size else None,score,', '.join(f'{n} {k}' for k,n in status.items()) or None,
           ', '.join(excess) or '—',', '.join(sorted(axe)) or '—']
    print('|'+'|'.join(str(x) if x is not None else 'UNVERIFIED' for x in cells)+'|')
print('\n## Matched development samples\n')
print('Each row pools D01 and D02 equally across two attempts per task. SD describes the pooled sample, including variation between briefs. Reused controls limit inference.\n')
print('|Guide|n|Mean seconds|Input mean|Input SD|Mean uncached input|Output mean|\n|---|---|---|---|---|---|---|')
for guide in ('old','none','anth','impeccable','taste','B','D','E','F','J'):
    names=[task+'-'+guide+suffix for task in ('D01','D02') for suffix in ('','2')]
    if not all(name in runs and runs[name][0]['status']==0 for name in names):
        continue
    rows=[runs[name][0] for name in names]
    inp=[r['usage']['input_tokens'] for r in rows]
    net=[r['usage']['input_tokens']-r['usage']['cached_input_tokens'] for r in rows]
    out=[r['usage']['output_tokens'] for r in rows]
    print(f"|{guide}|{len(rows)}|{statistics.mean(r['seconds'] for r in rows):.1f}|{statistics.mean(inp):.1f}|{statistics.stdev(inp):.1f}|{statistics.mean(net):.1f}|{statistics.mean(out):.1f}|")
