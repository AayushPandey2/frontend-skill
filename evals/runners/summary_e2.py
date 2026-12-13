"""Summarize Epoch 2 hard gates, token/time efficiency, and render diffs."""
import collections
import json
from pathlib import Path
import statistics
import tarfile

root = Path(__file__).resolve().parents[1]
e2 = root / 'epoch2'
archives = e2 / 'archives'
manifest_path = archives / 'manifest.json'
lh_path = e2 / 'lighthouse.jsonl'

runs = json.loads(manifest_path.read_text()) if manifest_path.exists() else []
lh = {}
if lh_path.exists():
    for line in lh_path.read_text().splitlines():
        if line.strip():
            rec = json.loads(line)
            lh[rec['run']] = rec

print('# Epoch 2 Hard Gates and Efficiency Summary\n')
print('|Run|Arm|Status|Changed|Sec|Input|Uncached|Output|KB|Perf|Flow|Net/Console|Init Ov|Zoom200 (1280@2x)|Text200 Ov (Scaled)|Motion|Focus|Serious Axe|\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')

arm_stats = collections.defaultdict(list)
for row in sorted(runs, key=lambda r: r['run']):
    name = row['run']
    arm = row.get('arm', name.split('-', 1)[1].rstrip('2'))
    usage = row.get('usage') or {}
    inp = usage.get('input_tokens')
    cached = usage.get('cached_input_tokens', 0)
    uncached = (inp - cached) if inp is not None else None
    out = usage.get('output_tokens')

    tar_path = archives / (name + '.tar.gz')
    kb = None
    if tar_path.exists():
        with tarfile.open(tar_path) as arc:
            if name + '/index.html' in arc.getnames():
                kb = round(arc.getmember(name + '/index.html').size / 1000, 1)

    obs = row.get('observations', {})
    flows = collections.Counter()
    net_issues = 0
    init_ov = []
    t200 = None
    t200_scaled = None
    z200 = None
    motion_bad = False
    focus_lost = False
    serious_axe = set()
    for w, o in sorted(obs.items(), key=lambda kv: int(kv[0])):
        flows[o.get('journey', 'UNVERIFIED')] += 1
        errs = [c for c in (o.get('console') or []) if c[0] in ('error', 'pageerror')]
        net_issues += len(errs) + len(o.get('blocked') or [])
        if o.get('overflow'):
            init_ov.append(f"{w}:+{o['overflow']}")
        if o.get('focusLost'):
            focus_lost = True
        if o.get('reducedAutoAdvanced'):
            motion_bad = True
        if w == '320':
            t200 = o.get('text200Overflow')
            t200_scaled = o.get('text200BodyScaled')
            z200 = o.get('zoom200Overflow')
        for key in ('axeSerious', 'forcedColorsAxeSerious'):
            if o.get(key):
                serious_axe.update(o[key])

    perf = lh.get(name, {}).get('scores', {}).get('performance')
    flow_str = ', '.join(f'{n} {k}' for k, n in sorted(flows.items())) if flows else 'UNVERIFIED'
    t200_str = f"{t200} ({'scaled' if t200_scaled else 'px-locked'})" if t200 is not None else 'UNVERIFIED'
    cells = [
        name, arm, row.get('status'),
        row.get('draftChanged') if row.get('draftChanged') is not None else '—',
        row.get('seconds'), inp, uncached, out, kb,
        f'{perf:.2f}' if isinstance(perf, (int, float)) else 'UNVERIFIED',
        flow_str, net_issues if obs else 'UNVERIFIED',
        ', '.join(init_ov) or ('0' if obs else 'UNVERIFIED'),
        z200 if z200 is not None else 'UNVERIFIED',
        t200_str,
        ('FAIL' if motion_bad else 'PASS') if obs else 'UNVERIFIED',
        ('LOST' if focus_lost else 'OK') if obs else 'UNVERIFIED',
        ', '.join(sorted(serious_axe)) or ('0' if obs else 'UNVERIFIED'),
    ]
    print('|' + '|'.join(str(c) for c in cells) + '|')

    arm_stats[arm].append({
        'ok': row.get('status') == 0,
        'seconds': row.get('seconds'),
        'inp': inp,
        'uncached': uncached,
        'out': out,
        'changed': row.get('draftChanged'),
        'net_clean': bool(obs) and net_issues == 0,
        'init_ov_clean': bool(obs) and not init_ov,
        'z200_clean': z200 == 0,
        't200_clean': t200 == 0 and bool(t200_scaled),
        'motion_clean': bool(obs) and not motion_bad,
        'focus_clean': bool(obs) and not focus_lost,
        'serious_axe_clean': bool(obs) and not serious_axe,
        'all_probes_ok': bool(obs) and all(o.get('journey') == 'completed probes' for o in obs.values()),
    })

print('\n## Per-Arm Aggregates\n')
print('|Arm|Runs|Gen OK|Flow OK|Net OK|Init Ov|Zoom200|Text200 (Scaled+0ov)|Motion OK|Focus OK|0 Serious Axe|Changed|Mean Sec|Mean Input|Mean Uncached|Mean Output|\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for arm in ('old', 'probe', 'noprobe', 'parity', 'none'):
    rows = arm_stats.get(arm, [])
    if not rows:
        continue
    n = len(rows)
    secs = [r['seconds'] for r in rows if r['seconds'] is not None]
    inps = [r['inp'] for r in rows if r['inp'] is not None]
    uncs = [r['uncached'] for r in rows if r['uncached'] is not None]
    outs = [r['out'] for r in rows if r['out'] is not None]
    chg = [r['changed'] for r in rows if r['changed'] is not None]
    print(
        f"|{arm}|{n}|{sum(r['ok'] for r in rows)}/{n}|{sum(r['all_probes_ok'] for r in rows)}/{n}|"
        f"{sum(r['net_clean'] for r in rows)}/{n}|{sum(r['init_ov_clean'] for r in rows)}/{n}|"
        f"{sum(r['z200_clean'] for r in rows)}/{n}|{sum(r['t200_clean'] for r in rows)}/{n}|"
        f"{sum(r['motion_clean'] for r in rows)}/{n}|{sum(r['focus_clean'] for r in rows)}/{n}|"
        f"{sum(r['serious_axe_clean'] for r in rows)}/{n}|"
        f"{f'{sum(chg)}/{len(chg)}' if chg else '—'}|"
        f"{statistics.mean(secs):.1f}|{statistics.mean(inps):.0f}|{statistics.mean(uncs):.0f}|{statistics.mean(outs):.0f}|"
    )
