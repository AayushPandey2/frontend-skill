"""Decode after judging. Keep exact pairs, avoid pretending correlated votes are trials."""
import collections
import json
from pathlib import Path
import statistics

ROOT=Path(__file__).resolve().parents[1]
reviews=ROOT/'reports/blind'
counts=collections.defaultdict(list)
duels=collections.defaultdict(list)
ratings=collections.defaultdict(list)
for path in sorted(reviews.glob('judge*.json')):
    key=json.loads(path.with_name(path.name.replace('judge','key')).read_text())
    review=json.loads(path.read_text())
    assert set(review)==set(key)
    for case,t in review.items():
        names={int(v):k for k,v in key[case].items()}
        assert set(map(int,t['ratings']))==set(names)
        for alias,values in t['ratings'].items():
            ratings[case,names[int(alias)]].append(values[:3])
        for left,right,winner in t['pairs']:
            a,b=names[int(left)],names[int(right)]
            choice='tie' if str(winner).lower()=='tie' else names[int(winner)]
            assert choice in (a,b,'tie')
            duels[case,*sorted([a,b])].append(choice)
            if a.endswith('2') != b.endswith('2'):
                continue  # unmatched exploratory pairs retained in raw table
            for self,other in [(a,b),(b,a)]:
                score=.5 if choice=='tie' else int(choice==self)
                counts[case,self,other.rstrip('2')].append(score)

def summary(arm,opponents,group):
    values=[value for (c,a,b),v in counts.items()
            if c.startswith(group) and a in arm and b in opponents for value in v]
    if not values:
        return '—'
    return f'{values.count(1)}/{values.count(.5)}/{values.count(0)} ({statistics.mean(values):.0%})'

print('# Decoded blind ballots\n')
print('Each cell gives wins/ties/losses and share with ties split evenly. D, E, F and J include matched repeats. Unmatched pairs remain in the lower table for transparency and are excluded from this summary. Votes reuse controls. Reviewers saw several entries together. No independence or significance assumption. A dash means no ballots.\n')
print('|Set|Arm|Original|No skill|Anthropic|Taste|Impeccable|B|D family|')
print('|---|---|---|---|---|---|---|---|---|')
for group in 'DV':
    for arms in [['B'],['D','D2'],['E','E2'],['F','F2'],['J','J2']]:
        if not any(k[1] in arms for k in counts):continue
        print('|'+group+'|'+arms[0]+'|'+'|'.join(summary(arms,r,group) for r in
              [['old'],['none'],['anth'],['taste'],['impeccable'],['B'],['D','D2']])+'|')
print('\n## Individual visual ratings\n')
print('Mean art direction, originality and composition on the frozen 0–4 anchors. No weighted total.\n')
print('|Case|Arm|Art|Originality|Type and composition|Reviews|\n|---|---|---|---|---|---|')
for (case,arm),values in sorted(ratings.items()):
    print('|'+case+'|'+arm+'|'+'|'.join(f'{statistics.mean(v):.2f}' for v in zip(*values))+f'|{len(values)}|')
print('\n## All pair decisions\n\n|Case|Left after sorting|Right after sorting|Choices in judge file order|\n|---|---|---|---|')
for key,values in sorted(duels.items()):
    print('|'+'|'.join(key)+'|'+', '.join(values)+'|')
