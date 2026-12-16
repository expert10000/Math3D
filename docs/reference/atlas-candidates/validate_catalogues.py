"""Structural and evidence checks; run after the two mathematical verifiers."""
from pathlib import Path
import csv
import json
import jsonschema
from collections import Counter

root = Path(__file__).parent
for folder, stem, entries, related, id_key, expected_rows in [
    ('curves', 'curve', 'curves', 'relatedCurveIds', 'curveId', 226),
    ('surfaces', 'surface', 'surfaces', 'relatedSurfaceIds', 'surfaceId', 201),
]:
    p = root / folder
    data = json.loads((p / f'{stem}-catalog.json').read_text())
    schema = json.loads((p / f'{stem}-catalog.schema.json').read_text())
    report = json.loads((p / 'verification-report.json').read_text())
    jsonschema.validate(data, schema)
    records = data[entries]
    ids = {x['id'] for x in records}
    assert len(ids) == len(records)
    for x in records:
        assert 0 <= x['canonicalRepresentation'] < len(x['representations']), x['id']
        assert set(x[related]) <= ids, x['id']
        for q in x['presets']:
            assert set(q['values']) <= set(x['parameters']), x['id']
        assert not x['verification'].get('math3dRuntimeQualified', False)
        assert x['verification']['status'] == 'offline_smoke_passed'
    case_ids = Counter(q[id_key] for q in report['cases'] if q['status'] == 'PASS')
    assert set(case_ids) == ids and report['fail'] == 0
    assert report['pass'] == report['scenarioCount'] == len(report['cases'])
    for o in records:
        assert case_ids[o['id']] == o['verification']['scenarioCount']
    with (p / 'source-coverage.csv').open(encoding='utf-8-sig') as f:
        source = list(csv.DictReader(f))
    assert len(source) == expected_rows
    assert len({q['source_link_id'] for q in source}) == expected_rows
    covered = {v for q in source for v in q['atlas_ids'].split(';') if v}
    assert covered == ids
    if folder == 'surfaces':
        with (p / 'source-coverage-fr.csv').open(encoding='utf-8-sig') as f:
            fr = list(csv.DictReader(f))
        assert len(fr) == len({x['source_link_id'] for x in fr}) == 209
        assert {v for q in fr for v in q['atlas_ids'].split(';') if v} <= ids
        assert {x.get('existingNativeAtlasId') for x in records if 'existingNativeAtlasId' in x} == {
            'torus', 'sphere', 'saddle', 'catenoid', 'cylinder', 'plane', 'cone'}
    print(f'{folder}: schema, IDs, related entries, presets, source coverage and offline evidence PASS')
