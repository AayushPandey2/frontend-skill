"""Stage anonymized frames for reviewers. Keep the key outside their folder."""
import argparse
import csv
import json
import random
import shutil
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('seed',type=int)
parser.add_argument('output',type=Path)
parser.add_argument('inputs',type=Path,nargs='+')
args=parser.parse_args()
rng=random.Random(args.seed)
args.output.mkdir(parents=True)
root=Path(__file__).resolve().parents[1]
key={}
with (root/'tasks.tsv').open() as f:
    cases={r['id']:r['brief'] for r in csv.DictReader(f,delimiter='\t')}
for case in ['D01','D02','V01','V02']:
    entries={d.name.split('-',1)[1]:d for folder in args.inputs for d in folder.glob(case+'-*')}
    if 'B' not in entries:
        continue
    aliases=dict(zip(sorted(entries),rng.sample(range(100,1000),len(entries))))
    key[case]=aliases
    dest=args.output/case
    dest.mkdir()
    pairs=[]
    for name,alias in aliases.items():
        for path in entries[name].glob('*/*.jpg'):
            parent=dest/str(alias)/path.parent.name
            parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(path,parent/path.name)
    comparisons = [('B','A'), ('B','C'), ('B','old'), ('B','B2'), ('D','B')]
    comparisons += [(arm,rival) for arm in ('D','D2') for rival in ('old','none','anth','taste','impeccable')]
    for left,right in comparisons:
        if left in aliases and right in aliases:
            pairs.append(rng.sample([aliases[left],aliases[right]],2))
    rng.shuffle(pairs)
    (dest/'brief.txt').write_text(cases[case]+'\n'+json.dumps(pairs))
args.output.with_suffix('.key').write_text(json.dumps(key,indent=2))
