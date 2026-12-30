# Before (KOLONİ-1) / after (KOLONİ-1.1) of the natural runs: python3 tablo.py > TABLO.md
import json, os
H = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(H, '../../koloni1/regression'); B = H
load = lambda d, f: {tuple(r.get(k) for k in ('name', 'seed', 'st')): r for r in map(json.loads, open(f'{d}/{f}'))}
T = {'slowestHour', 'heavyHours', 'slow', 'heavy', 'hour50', 'hour95', 'ms'}
def strip(x):
    if isinstance(x, dict): return {k: strip(v) for k, v in x.items() if k not in T and not k.lower().endswith('ms')}
    return [strip(v) for v in x] if isinstance(x, list) else x
n = lambda x: '–' if x is None else x
for f in ('sp_orbit', 'sp_land', 'sp_home', 'sp_return'):
    a, b = load(A, f'natural-{f}.jsonl'), load(B, f'natural-{f}.jsonl')
    print(f'\n### {f}\n\n| Koşu | Dünya | KOLONİ-1 | saat | KOLONİ-1.1 | saat | itici önce → sonra | eksi / kriz |\n|---|---|---|---|---|---|---|---|')
    for k in a:
        x, y = a[k], b[k]
        print(f"| {k[0]} | {k[1]} | {x['ended']} | {n(x.get('hours'))} | {y['ended']} | {n(y.get('hours'))} | {-x['costs'].get('fuel', x['costs'].get('biomass', 0))} t → {-y['costs'].get('fuel', y['costs'].get('biomass', 0))} t | {y['negative']} / {y['crises']} |")
a, b = load(A, 'natural-mining.jsonl'), load(B, 'natural-mining.jsonl')
print('\n### Doğal asteroit madenciliği\n\n| Koşu | Önce t | sefer | Sonra t | sefer | Sonuç (sonra) | eksi / kriz |\n|---|---|---|---|---|---|---|')
s = lambda r: sum((r.get('delivered') or {}).values()); p = q = 0; pn = qn = 0
for k in a:
    x, y = s(a[k]), s(b[k]); p += x; q += y; pn += x > 0; qn += y > 0
    print(f"| {k[0]} | {x:g} | {len(a[k].get('trips', []))} | {y:g} | {len(b[k].get('trips', []))} | {b[k]['ended']} | {b[k].get('negative')} / {b[k].get('crises')} |")
print(f'| **Toplam** | **{p:g}** ({pn} başarılı) | | **{q:g}** ({qn} başarılı) | | | |')
a, b = load(A, 'natural-driver.jsonl'), load(B, 'natural-driver.jsonl')
print('\n### Titanyum → ileri alaşım → fırlatıcı\n\n| Koşu | | gün | teslim | ürün |\n|---|---|---|---|---|')
for k in a:
    for t, r in (('önce', a[k]), ('sonra', b[k])): print(f"| {k[0]} | {t} | {r['days']} | {r['delivered']} | {r['ended']} |")
a, b = load(A, 'ai-mining.jsonl'), load(B, 'ai-mining.jsonl')
print('\n### YZ madenciliği (değişen satırlar)\n\n| Dünya / devlet | önce | sonra |\n|---|---|---|')
for k in a:
    if strip(a[k]) != strip(b[k]): print(f"| {k[1]} / {k[2]} | {a[k].get('trips')} | {b[k].get('trips')} |"[:400])
