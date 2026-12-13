"""Stage anonymized Epoch 2 frames for independent blind review. Keep key outside packet."""
import argparse
import csv
import json
import random
import shutil
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('seed', type=int)
parser.add_argument('output', type=Path)
parser.add_argument('inputs', type=Path, nargs='+')
parser.add_argument('--rep', type=int, choices=[1, 2], default=1)
args = parser.parse_args()

rng = random.Random(args.seed)
args.output.mkdir(parents=True)
root = Path(__file__).resolve().parents[1]
key = {}

with (root / 'tasks.tsv').open() as f:
    cases = {r['id']: r['brief'] for r in csv.DictReader(f, delimiter='\t')}

e2_cases = ['D05', 'D08', 'D14', 'D15', 'D20', 'D27']
suffix = '2' if args.rep == 2 else ''
arms = ['old', 'probe', 'noprobe', 'parity', 'none']

for case in e2_cases:
    entries = {}
    for folder in args.inputs:
        for d in folder.glob(case + '-*'):
            run_file = d / 'run.json'
            if not run_file.exists() or not (d / '1440/viewport.jpg').exists():
                continue
            if json.loads(run_file.read_text()).get('status') != 0:
                continue
            arm_name = d.name.split('-', 1)[1]
            if suffix:
                if arm_name.endswith('2') and arm_name[:-1] in arms:
                    entries[arm_name] = d
            else:
                if not arm_name.endswith('2') and arm_name in arms:
                    entries[arm_name] = d
    if not entries:
        continue
    aliases = dict(zip(sorted(entries), rng.sample(range(100, 1000), len(entries))))
    key[case] = aliases
    dest = args.output / case
    dest.mkdir()
    for name, alias in aliases.items():
        for path in entries[name].glob('*/*.jpg'):
            parent = dest / str(alias) / path.parent.name
            parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, parent / path.name)

    pairs = []
    pair_specs = [
        ('probe', 'old'),
        ('probe', 'noprobe'),
        ('probe', 'parity'),
        ('probe', 'none'),
        ('noprobe', 'old'),
    ]
    for a, b in pair_specs:
        la, lb = a + suffix, b + suffix
        if la in aliases and lb in aliases:
            pairs.append(rng.sample([aliases[la], aliases[lb]], 2))
    rng.shuffle(pairs)
    (dest / 'brief.txt').write_text(cases[case] + '\n' + json.dumps(pairs))

key_path = args.output.with_name(args.output.name + '.key.json')
key_path.write_text(json.dumps(key, indent=2))
