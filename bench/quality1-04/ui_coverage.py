"""Compare original assertion names and counts with the per-section B0 run."""
import argparse
import collections
import json
import re
from pathlib import Path

PARTS = """
core pregame hud vehicles android f63 close k1 t11 k2 k21 k3 e1 e2 v1 v2 v3 l1 l11
b1 b2 yorunge uza1 uza1b uza1c uza1d uzanat yersecb yersecc yersecd yersece
astnat ast ast11 kolnat kol gornat gor yas
""".split()
CORE = {'desktop', 'mobile', 'portrait', 'viewport', 'fullscreen', 'art', 'layers', 'camera', 'auto'}
PREGAME = {'menu', 'pregame', 'life', 'economy'}


def section(name):
    prefix = re.split(r'[\s:(]', name, 1)[0]
    if prefix in CORE:
        return 'core'
    if prefix in PREGAME:
        return 'pregame'
    if prefix == 'air/sub':
        return 'vehicles'
    if prefix.startswith('close-'):
        return 'close'
    if prefix not in PARTS:
        raise ValueError(f'Cannot identify the section for {name!r}')
    return prefix


def read_json(path):
    return json.loads(path.read_text()) if path.exists() else None


def read_status(path):
    return int(path.read_text().strip()) if path.exists() else None


def stable_name(name):
    if name.startswith('close-01 '):
        return re.sub(r'tap on sector \d+ still selects it', 'tap on measured sector still selects it', name)
    if name.startswith('close-05 ('):
        return re.sub(r'\d+ drawn, \d+ hidden for room', 'drawn and hidden counts measured', name)
    return name


def summarize_part(path):
    raw = read_json(path / 'results.json')
    status = read_status(path / 'exit.txt')
    if raw is None:
        return {'exit': status, 'passed': 0, 'failed': 0, 'names': [],
                'result': 'missing' if status is None else 'runner-error'}
    failed = [r for r in raw['results'] if not r['ok']]
    return {'exit': status, 'commit': raw.get('commit'), 'chromium': raw['chromium'], 'parts': raw['parts'],
            'passed': len(raw['results']) - len(failed), 'failed': len(failed), 'failures': failed,
            'names': [r['name'] for r in raw['results']],
            'result': 'pass' if not failed and status == 0 else 'fail'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--raw', required=True, type=Path)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--expected-build', required=True)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    old = read_json(args.archive)
    assert len(old['parts']) == len(PARTS) == 39
    assert set(old['parts']) == set(PARTS)
    old_parts = {p: [] for p in PARTS}
    for record in old['results']:
        old_parts[section(record['name'])].append(record['name'])
    assert sum(map(len, old_parts.values())) == 1644

    part_rows = []
    flake_ledger = []
    for part in PARTS:
        reference_names = old_parts[part]
        first = summarize_part(args.raw / 'ui' / 'first' / part)
        repeat = summarize_part(args.raw / 'ui' / 'retry' / part)
        chosen = repeat if repeat['result'] != 'missing' else first
        for run in [first, repeat]:
            if 'parts' in run:
                assert run['parts'] == [part] and run['commit'] == args.expected_build, (part, run)
        exact_names = collections.Counter(reference_names) == collections.Counter(chosen['names'])
        old_names = collections.Counter(map(stable_name, reference_names))
        new_names = collections.Counter(map(stable_name, chosen['names']))
        stable_names = old_names == new_names
        pairable = len(reference_names) == len(chosen['names'])
        differences = [{'ordinal': index, 'reference': before, 'actual': after}
                       for index, (before, after) in enumerate(zip(reference_names, chosen['names']), 1)
                       if before != after] if pairable and not exact_names else None
        row = {'part': part, 'originalCount': len(reference_names), 'exactNames': exact_names,
               'sameAssertionsAfterMeasuredLabelNormalization': stable_names,
               'sameCount': pairable, 'nameChangesByOrdinal': differences,
               'first': {k: v for k, v in first.items() if k != 'names'},
               'repeat': {k: v for k, v in repeat.items() if k != 'names'},
               'chosen': 'first' if chosen is first else 'retry'}
        if not stable_names:
            row['unmatchedOriginal'] = list((old_names - new_names).elements())
            row['unmatchedActual'] = list((new_names - old_names).elements())
        part_rows.append(row)
        if first['result'] != 'pass' and first['result'] != 'missing':
            flake_ledger.append({'part': part, 'firstExit': first['exit'], 'firstResult': first['result'],
                                 'firstFailures': first.get('failures', []), 'sameBuildRetry': repeat['result'],
                                 'retryExit': repeat['exit'], 'retryFailures': repeat.get('failures', [])})
    merged = {}
    for run in ['first', 'final']:
        path = args.raw / 'ui' / 'merged' / run
        result = read_json(path / 'results.json')
        if result is None:
            merged[run] = {'exit': read_status(path / 'exit.txt')}
            continue
        assert result['commit'] == args.expected_build
        merged[run] = {'exit': read_status(path / 'exit.txt'), 'commit': result['commit'],
                       'chromium': result['chromium'], 'sections': len(result['runs']),
                       'passed': sum(bool(r['ok']) for r in result['results']),
                       'failed': sum(not r['ok'] for r in result['results'])}
    payload = {'archive': args.archive.as_posix(), 'referenceBuild': old['commit'],
               'expectedBuild': args.expected_build, 'merged': merged, 'parts': part_rows,
               'retryLedger': flake_ledger}
    args.output.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps(merged, ensure_ascii=False))
    for row in part_rows:
        if not row['exactNames']:
            print(row['part'], 'size match:', row['sameCount'],
                  'old:', row['originalCount'], 'changed names:', len(row['nameChangesByOrdinal'] or []))


if __name__ == '__main__':
    main()
