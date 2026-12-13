"""Decode Epoch 2 blind ballots, compute per-rep, per-domain win shares and inter-judge disagreement."""
import collections
import json
from pathlib import Path
import statistics

ROOT = Path(__file__).resolve().parents[1]
reviews = ROOT / 'epoch2/blind'

counts = collections.defaultdict(list)
counts_by_rep = collections.defaultdict(list)
counts_by_case = collections.defaultdict(list)
duels = collections.defaultdict(list)
ratings = collections.defaultdict(list)
judge_choices = collections.defaultdict(dict)  # (rep, case, sorted_pair) -> {judge_name: choice}

for path in sorted(reviews.glob('judge*.json')):
    key_path = path.with_name(path.name.replace('judge', 'key'))
    if not key_path.exists():
        continue
    key = json.loads(key_path.read_text())
    review = json.loads(path.read_text())
    assert set(review) == set(key), f'{path.name} cases mismatch key'
    judge_id = path.stem
    for case, t in review.items():
        names = {int(v): k for k, v in key[case].items()}
        rep = 'Rep 2' if any(arm.endswith('2') for arm in names.values()) else 'Rep 1'
        assert set(map(int, t['ratings'])) == set(names), f'{path.name} {case} ratings mismatch'
        for alias, values in t['ratings'].items():
            arm_base = names[int(alias)].rstrip('2')
            ratings[case, names[int(alias)]].append(values[:3])
            ratings['ALL', arm_base].append(values[:3])
        for left, right, winner in t['pairs']:
            a, b = names[int(left)], names[int(right)]
            choice = 'tie' if str(winner).lower() == 'tie' else names[int(winner)]
            assert choice in (a, b, 'tie'), f'invalid winner {winner} in {path.name} {case}'
            pair_key = tuple(sorted([a, b]))
            duels[case, *pair_key].append(choice)
            judge_choices[rep, case, pair_key][judge_id] = choice
            for self_arm, other_arm in [(a, b), (b, a)]:
                score = 0.5 if choice == 'tie' else int(choice == self_arm)
                s_base, o_base = self_arm.rstrip('2'), other_arm.rstrip('2')
                counts[s_base, o_base].append(score)
                counts_by_rep[rep, s_base, o_base].append(score)
                counts_by_case[case, s_base, o_base].append(score)


def fmt(values):
    if not values:
        return '—'
    return f"{values.count(1)}/{values.count(0.5)}/{values.count(0)} ({statistics.mean(values):.0%})"


print('# Epoch 2 Decoded Blind Ballots\n')
print('Each cell gives wins/ties/losses and win share (ties = 0.5). Only matched within-repetition pairs are compared.\n')
print('|Arm vs Opponent|Overall|Rep 1|Rep 2|Domains > 50% (pooled)|\n|---|---|---|---|---|')
domains = ['D05', 'D08', 'D14', 'D15', 'D20', 'D27']
for a, b in [('probe', 'old'), ('probe', 'noprobe'), ('probe', 'parity'), ('probe', 'none'), ('noprobe', 'old')]:
    dom_wins = sum(1 for d in domains if counts_by_case[d, a, b] and statistics.mean(counts_by_case[d, a, b]) > 0.5)
    dom_total = sum(1 for d in domains if counts_by_case[d, a, b])
    print(f"|{a} vs {b}|{fmt(counts[a, b])}|{fmt(counts_by_rep['Rep 1', a, b])}|{fmt(counts_by_rep['Rep 2', a, b])}|{dom_wins}/{dom_total}|")

total_pairs = 0
disagreed = 0
for (_, _, _), votes in sorted(judge_choices.items()):
    vals = list(votes.values())
    if len(vals) >= 2:
        total_pairs += 1
        if len(set(vals)) > 1:
            disagreed += 1
print(f"\nInter-judge disagreement: {disagreed}/{total_pairs} matched pairs ({(disagreed / total_pairs):.0%})" if total_pairs else "\nInter-judge disagreement: UNVERIFIED")

print('\n## Per-Domain Pooled Win Shares\n')
print('|Case|probe vs old|probe vs noprobe|probe vs parity|probe vs none|noprobe vs old|\n|---|---|---|---|---|---|')
for d in domains:
    row = [d] + [fmt(counts_by_case[d, a, b]) for a, b in [('probe', 'old'), ('probe', 'noprobe'), ('probe', 'parity'), ('probe', 'none'), ('noprobe', 'old')]]
    print('|' + '|'.join(row) + '|')

print('\n## Mean Visual Ratings (0–4 anchors)\n')
print('|Case|Arm|Art direction|Originality|Type and composition|Reviews|\n|---|---|---|---|---|---|')
for (case, arm), values in sorted(ratings.items()):
    means = '|'.join(f'{statistics.mean(v):.2f}' for v in zip(*values))
    print(f'|{case}|{arm}|{means}|{len(values)}|')

print('\n## Raw Pair Decisions\n\n|Case|Left|Right|Choices|\n|---|---|---|---|')
for (case, a, b), choices in sorted(duels.items()):
    print(f'|{case}|{a}|{b}|{", ".join(choices)}|')
