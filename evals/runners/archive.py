"""Preserve observations, not third-party guide text or internal thread IDs."""
import hashlib
import json
import sys
import tarfile
import tempfile
from pathlib import Path

source, dest, *extra = map(Path,sys.argv[1:])
dest.mkdir(exist_ok=True,parents=True)
rows=[]
for run in sorted((run for directory in [source,*extra] for run in directory.glob('*-*')),key=lambda r:r.name):
    if rows and rows[-1]['run']==run.name:
        raise ValueError(f'duplicate run: {run.name}')
    meta=json.loads((run/'run.json').read_text())
    events=[json.loads(s) for s in (run/'events.jsonl').read_text().splitlines()]
    commands=[]
    for e in events:
        i=e.get('item',{})
        if e['type']=='item.completed' and i['type']=='command_execution':
            commands.append(dict(cmd=i['command'],exit=i['exit_code'],
                                 bytes=len(i['aggregated_output'].encode())))
    summary=dict(run=run.name,**meta,commands=commands,observations={})
    with tempfile.TemporaryDirectory() as temp, tarfile.open(dest/(run.name+'.tar.gz'),'w:gz') as tar:
        trace=Path(temp)/'trace.json'
        trace.write_text(json.dumps(commands,indent=2))
        tar.add(trace,arcname=run.name+'/trace.json')
        for p in sorted(run.rglob('*')):
            if not p.is_file() or p.name=='events.jsonl':
                continue
            if p.name=='log.json':
                data=json.loads(p.read_text())
                summary['observations'][p.parent.name]=dict(
                    journey=data.get('journey','UNVERIFIED'),error=data.get('error',data.get('incomplete')),
                    overflow=data.get('initial',{}).get('overflow'),
                    console=data['console'],blocked=data['blocked'],
                    axe=[v['id'] for v in data['axe']] if 'axe' in data else None,
                    stateAxe=[v['id'] for v in data['stateAxe']] if 'stateAxe' in data else None)
            tar.add(p,arcname=str(p.relative_to(run.parent)))
    summary['sha256']=hashlib.sha256((dest/(run.name+'.tar.gz')).read_bytes()).hexdigest()
    rows.append(summary)
    print(run.name,meta['status'],len(summary['observations']),meta['usage']['input_tokens'] if meta['usage'] else '-',set(x['journey'] for x in summary['observations'].values()))
(dest/'manifest.json').write_text(json.dumps(rows,indent=2)+'\n')
