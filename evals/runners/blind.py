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
parser.add_argument('--round',choices=['initial','followup','repeat','art','art-repeat','validation','integrated','integrated-repeat'],default='initial')
args=parser.parse_args()
rng=random.Random(args.seed)
args.output.mkdir(parents=True)
root=Path(__file__).resolve().parents[1]
key={}
with (root/'tasks.tsv').open() as f:
    cases={r['id']:r['brief'] for r in csv.DictReader(f,delimiter='\t')}
cases_to_review = list(cases)[38:] if args.round=='validation' else ['D01','D02','V01','V02']
for case in cases_to_review:
    entries={d.name.split('-',1)[1]:d for folder in args.inputs for d in folder.glob(case+'-*')}
    if args.round=='initial':
        entries={k:v for k,v in entries.items() if k in ('A','B','B2','C','D','D2','anth','taste','impeccable','old','none')}
    else:
        suffix='2' if args.round.endswith('repeat') else ''
        candidate='J' if args.round.startswith('integrated') else ('F' if args.round.startswith('art') else 'E')
        entries={k:v for k,v in entries.items() if k in {x+suffix for x in ('D',candidate,'anth','taste','impeccable','old','none')}}
    if not entries:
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
    if args.round!='initial':
        comparisons=[(candidate+suffix,n+suffix) for n in ('old','none','anth','taste','impeccable','D')]
        if args.round=='repeat':
            comparisons += [('D2',n+'2') for n in ('old','none','anth','taste','impeccable')]
    for left,right in comparisons:
        if left in aliases and right in aliases:
            pairs.append(rng.sample([aliases[left],aliases[right]],2))
    rng.shuffle(pairs)
    (dest/'brief.txt').write_text(cases[case]+'\n'+json.dumps(pairs))
args.output.with_suffix('.key').write_text(json.dumps(key,indent=2))
