# One line for each natural run: when it settled, every change of its people, how it ended. python3 -I bench/koloni1-1/natural/ozet.py
import glob, json, os
S = os.path.dirname(os.path.abspath(__file__)) + '/'
for f in sorted(glob.glob(S + '*.jsonl')) + sorted(glob.glob(S + 'onceki/*.jsonl')):
    for l in open(f):
        r = json.loads(l)
        by = {}
        for x in r['life']:
            by.setdefault(x[1], []).append((x[0], x[2]))
        set_ = [t['done'] for t in r['trips'] if t['job'] in ('settle', 'planet', 'kit')]
        n = f[len(S):-6].ljust(20)
        if not by:
            print(n, 'settled', set_, 'nobody alive at any look; ended', r['ended'], r['days'], 'days')
        for body, p in by.items():
            out = [p[0]] + [b for a, b in zip(p, p[1:]) if a[1] != b[1]]
            supply = len([x for x in r['far'] if x.endswith('* done')])
            print(n, body, 'settled', set_, 'people', ' '.join(f'{h}h:{k}' for h, k in out), 'last look', f'{p[-1][0]}h:{p[-1][1]}', 'days', round((p[-1][0] - p[0][0]) / 24), 'supply ships', supply, 'claim', r['at'].get('far second tile'), 'negative', r['negative'], 'invalid', r['invalid'], 'home alarms', r['crises'])
