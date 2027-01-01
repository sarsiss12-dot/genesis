"""Summarize each crossed A/B comparison from the untruncated Q1-04 samples."""
import argparse
import collections
import itertools
import json
import statistics
from pathlib import Path


def envelope(values):
    return {'median': statistics.median(values), 'min': min(values), 'max': max(values)} if values else None


def delta(base, candidate):
    return 100 * (candidate / base - 1)


def noise(values):
    center = statistics.median(values)
    pairwise = [100 * abs(a - b) / center for a, b in itertools.combinations(values, 2)]
    return {'values': values, 'pairwisePercent': envelope(pairwise)}


def match(a, b):
    keys = ['hash', 'seed', 'population', 'tick', 'activity', 'symbols', 'quality', 'hud', 'speed', 'viewport',
            'zoom', 'radius', 'camera', 'overlay', 'complexes', 'modules', 'local', 'space']
    return [key for key in keys if a['initial'][key] != b['initial'][key]]


def metrics(data):
    fixed, live = data['fixed'], data['live']
    controls = [{**c, 'moved': c['scroll'] > c['previous']['scroll'],
                 'needed': c['previous']['max'] - c['previous']['scroll'] > 1} for c in data['control']]
    return {
        'file': data['file'], 'frame': live['frameStats'], 'frameFixed': fixed['frameStats'],
        'render': live['renderStats'], 'tick': live['tickStats'],
        'renderFixed': fixed['renderStats'], 'tickFixed': fixed['tickStats'],
        'elapsedMs': live['elapsedMs'], 'dropped': live['dropped'], 'ticks': live['endTick'] - live['startTick'],
        'controls': controls, 'controlError': data.get('controlError'),
        'layout': data['layout'], 'heap': data['heap'], 'ring': live['ring'],
        'drawnInitially': data['initial']['drawn'], 'drawnAtEnd': data['end']['drawn'],
        'pageErrors': data['errors'], 'consoleMessages': data['messages'],
    }


def summarize(cell, config):
    rows = []
    missing = []
    for cycle in range(1, config['cycles'] + 1):
        for pair in ('AB', 'BA'):
            runs = cell.get((cycle, pair), {})
            if set(runs) != {'base', 'candidate'}:
                missing.append({'cycle': cycle, 'pair': pair, 'present': list(runs)})
                continue
            a, b = (runs[k] for k in ('base', 'candidate'))
            mismatch = match(a, b)
            if a['fixed']['endHash'] != b['fixed']['endHash']:
                mismatch.append('fixedEndHash')
            fixed_a, fixed_b = (r['fixed']['frameStats']['p95'] for r in (a, b))
            live_a, live_b = (r['live']['frameStats']['p95'] for r in (a, b))
            rows.append({'cycle': cycle, 'pair': pair, 'initialOrFixedEndMismatch': mismatch,
                         'base': metrics(a), 'candidate': metrics(b),
                         'fixedPercent': delta(fixed_a, fixed_b), 'livePercent': delta(live_a, live_b),
                         'fixedMs': fixed_b - fixed_a, 'liveMs': live_b - live_a})
    if not rows:
        return {'decision': 'OPEN', 'reasons': ['no measured pair'], 'pairs': rows, 'missing': missing}

    baseline_fixed = noise([row['base']['frameFixed']['p95'] for row in rows])
    baseline_live = noise([row['base']['frame']['p95'] for row in rows])
    fixed_change = envelope([row['fixedPercent'] for row in rows])
    live_change = envelope([row['livePercent'] for row in rows])
    fixed_margin = max(10, (baseline_fixed['pairwisePercent'] or {'median': 0})['median'])
    live_margin = max(10, (baseline_live['pairwisePercent'] or {'median': 0})['median'])
    shifted = sum(row['fixedPercent'] > fixed_margin and row['livePercent'] > live_margin for row in rows)
    open_reasons = []
    if missing or len(rows) < 4:
        open_reasons.append('fewer than four fully paired observations')
    if any(row['initialOrFixedEndMismatch'] for row in rows):
        open_reasons.append('initial scene or fixed tick-end mismatch')
    for row in rows:
        for role in ('base', 'candidate'):
            run = row[role]
            if run['frame']['n'] < config['minimumLiveFrames']:
                open_reasons.append(f"{row['cycle']}/{row['pair']} {role}: fewer live frames than the target")
            if run['frameFixed']['n'] < config['fixedFrames'] or run['pageErrors']:
                open_reasons.append(f"{row['cycle']}/{row['pair']} {role}: incomplete fixed raster or page error")
            if len(run['controls']) != 3 or run['controlError'] or any(
                (not c['closeHit']['contained']) or (c['needed'] and not c['moved']) for c in run['controls']
            ):
                open_reasons.append(f"{row['cycle']}/{row['pair']} {role}: control/scroll/hit observation requires review")
    eligible = not open_reasons
    if eligible and fixed_change['median'] <= 10 and live_change['median'] <= 10:
        decision = 'PASS-candidate'
    elif eligible and fixed_change['median'] > fixed_margin and live_change['median'] > live_margin and shifted >= 3:
        decision = 'REGRESSION-candidate'
    else:
        decision = 'OPEN'
        if eligible:
            open_reasons.append('p95 direction, threshold or noise does not support acceptance')
    return {
        'decision': decision, 'reasons': open_reasons, 'missing': missing,
        'fixedPercent': fixed_change, 'livePercent': live_change,
        'fixedMs': envelope([row['fixedMs'] for row in rows]),
        'liveMs': envelope([row['liveMs'] for row in rows]),
        'baseFixedNoise': baseline_fixed, 'baseLiveNoise': baseline_live,
        'pairsOverNoiseAndThreshold': shifted,
        'droppedTicks': {role: [row[role]['dropped'] for row in rows] for role in ('base', 'candidate')},
        'pairs': rows,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('raw', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    config = json.loads((args.raw / 'config.json').read_text())
    grouped = collections.defaultdict(lambda: collections.defaultdict(dict))
    failed = []
    for path in sorted(args.raw.glob('[0-9]-*.json')):
        data = json.loads(path.read_text())
        if 'error' in data:
            failed.append({'file': path.name, 'error': data['error']})
            continue
        data['file'] = path.name
        key = '-'.join((data['scene'], 'on' if data['activity'] else 'off'))
        grouped[key][data['cycle'], data['pair']][data['version']] = data
    names = ['natural-off', 'natural-on', 'crowd-off', 'crowd-on']
    cells = {name: summarize(grouped[name], config) for name in names}
    args.output.write_text(json.dumps({'config': config, 'errors': failed, 'cells': cells}, indent=2) + '\n')
    for name, row in cells.items():
        print(name, row['decision'], len(row['pairs']), row.get('fixedPercent'), row.get('livePercent'))


if __name__ == '__main__':
    main()
