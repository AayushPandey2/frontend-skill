"""Archive Epoch 2 runs cleanly, omitting raw events_pass*.jsonl."""
import hashlib
import json
import sys
import tarfile
from pathlib import Path

source, dest = map(Path, sys.argv[1:3])
dest.mkdir(exist_ok=True, parents=True)
rows = []
for run in sorted(source.glob('*-*'), key=lambda r: r.name):
    if not (run / 'run.json').exists():
        continue
    meta = json.loads((run / 'run.json').read_text())
    summary = dict(run=run.name, **meta, observations={})
    tar_path = dest / (run.name + '.tar.gz')
    with tarfile.open(tar_path, 'w:gz') as tar:
        for p in sorted(run.rglob('*')):
            if not p.is_file() or p.name.startswith('events'):
                continue
            if p.name == 'log.json':
                data = json.loads(p.read_text())
                all_axe = []
                for k in ('axe', 'stateAxe', 'errorAxe', 'confirmAxe', 'postUndoAxe', 'extraAxe'):
                    if data.get(k):
                        all_axe.extend(data[k])
                fc_axe = data.get('forcedColorsAxe') or []
                t200 = data.get('text200') or {}
                summary['observations'][p.parent.name] = dict(
                    journey=data.get('journey', 'UNVERIFIED'),
                    error=data.get('error', data.get('incomplete')),
                    focusLost=bool(data.get('focusLost')),
                    overflow=data.get('initial', {}).get('overflow'),
                    text200Overflow=t200.get('overflow'),
                    text200BodyScaled=t200.get('bodyFontScaled'),
                    text200ClippedHeading=any(f.get('issue') == 'check clipped heading' for f in (t200.get('probeFindings') or [])),
                    zoom200Overflow=(data.get('zoom200') or {}).get('overflow'),
                    reducedRunningAnimations=(data.get('reduced') or {}).get('runningAnimations'),
                    reducedAutoAdvanced=(data.get('reduced') or {}).get('autoAdvanced'),
                    console=data['console'],
                    blocked=data['blocked'],
                    axe=sorted({v['id'] for v in all_axe}) if 'axe' in data else None,
                    axeSerious=sorted({v['id'] for v in all_axe if v.get('impact') in ('serious', 'critical')}) if 'axe' in data else None,
                    forcedColorsAxeSerious=sorted({v['id'] for v in fc_axe if v.get('impact') in ('serious', 'critical')}) if 'forcedColorsAxe' in data else None,
                )
            tar.add(p, arcname=str(p.relative_to(run.parent)))
    summary['sha256'] = hashlib.sha256(tar_path.read_bytes()).hexdigest()
    rows.append(summary)
    print(run.name, meta['status'], len(summary['observations']), meta['usage']['input_tokens'] if meta['usage'] else '-', set(x['journey'] for x in summary['observations'].values()))
(dest / 'manifest.json').write_text(json.dumps(rows, indent=2) + '\n')
