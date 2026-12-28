"""Build the mobile reference pack from public data, outside of app startup.

Run python3 scripts/build-immersion.py CACHE_DIR. See THIRD_PARTY_NOTICES.md.
The two Jiten URLs are rolling releases. Review changed hashes and coverage before
updating them. No screenshots, recordings, or account data are in this pack.
"""
import csv
import gzip
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1])
OUT = ROOT / 'assets/immersion'
BASE = 'https://raw.githubusercontent.com/uball/kanji-db-data/a0ca332b153a7538d1f8fd93d515dea4088e87f6/data/'
RANKS = 'https://api.jiten.moe/api/frequency-list/download?downloadType=csv'
SOURCES = {
    'global.csv': RANKS,
    'anime.csv': RANKS + '&mediaType=1',
    'kanji.csv': 'https://raw.githubusercontent.com/kanjialive/kanji-data-media/e1e24d39fc43e839948a8c7e99743b0994dedad5/language-data/ka_data.csv',
    'phonetic-series.tsv': BASE + 'phonetic-series.tsv',
    'homophone-groups.tsv': BASE + 'homophone-groups.tsv',
    'kunyomi-groups.tsv': BASE + 'kunyomi-groups.tsv',
    'particles.zip': 'https://repository.ninjal.ac.jp/record/2000644/files/nihongo_kakujoshi_database_20260430.zip',
    'verbs.zip': 'https://repository.ninjal.ac.jp/record/2000614/files/nihongo_kihon_doushi_database_202602.zip',
    'shirabe.gz': 'https://shirabe.org/api/v1/dictionary-packs/shirabe/519273dd2d845fd2',
}
HASHES = json.loads((OUT / 'sources.json').read_text())
CACHE.mkdir(exist_ok=True, parents=True)
for name, url in SOURCES.items():
    path = CACHE / name
    if not path.exists():
        subprocess.run(['curl', '-fsSL', '--retry', '2', url, '-o', str(path)], check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != HASHES[name]:
        raise ValueError(f'Check upstream change before updating {name}')

def rows(filename, delimiter=','):
    with open(CACHE / filename, encoding='utf-8-sig', newline='') as f:
        yield from csv.DictReader(f, delimiter=delimiter)

def catalog(filename):
    data = json.loads((ROOT / 'research/data' / filename).read_text())
    return [s for s in data['subjects'] if s['hiddenAt'] is None]

wk = catalog('wanikani-vocabulary-exclusions.snapshot.json')
kanji = {s['characters'] for s in catalog('wanikani-kanji-levels.snapshot.json')}
vocab = {(s['characters'], r) for s in wk for r in s['readings']}
for pack in json.loads((ROOT / 'web/src/features/custom-srs/catalog.generated.json').read_text()):
    vocab.update((w['characters'], w['reading']) for w in pack['words'])

def ranks(filename):
    result = {}
    for r in rows(filename):
        key = (r['Word'], r['Form'])
        if key in vocab:
            result[key] = int(r['Rank']) if key not in result else None
    return result

overall = ranks('global.csv')
anime = ranks('anime.csv')
rank_map = {w + '/' + r: [overall.get((w,r)), anime.get((w,r))]
            for w,r in sorted(vocab) if overall.get((w,r)) or anime.get((w,r))}
(OUT / 'ranks.json').write_text('{\n' + ',\n'.join(
    '  ' + json.dumps(k, ensure_ascii=False) + ': ' + json.dumps(v)
    for k, v in rank_map.items()) + '\n}\n')

path = CACHE / 'reference.db'
path.unlink(missing_ok=True)
db = sqlite3.connect(path)
db.executescript('''
CREATE TABLE words (word TEXT, reading TEXT, meaning TEXT, kind TEXT, entry TEXT);
CREATE TABLE compounds (kanji TEXT, word TEXT, reading TEXT, meaning TEXT, recording TEXT);
CREATE TABLE family (component TEXT, reading TEXT, kanji TEXT);
CREATE TABLE sounds (reading TEXT, word TEXT, PRIMARY KEY(reading,word)) WITHOUT ROWID;
CREATE TABLE cases (verb TEXT, reading TEXT, sentence TEXT, phrase TEXT, particle TEXT, role TEXT, pattern TEXT);
CREATE TABLE verbs (verb TEXT, reading TEXT, sentence TEXT, ruby TEXT);
''')

for item in rows('kanji.csv'):
    for idx, (term, definition) in enumerate(json.loads(item['examples'])):
        pair = re.fullmatch('(.+?)（(.+?)）', term)
        if pair:
            recording = item['kname'] + '_06_' + chr(97+idx)
            db.execute('INSERT INTO compounds VALUES (?,?,?,?,?)', (item['kanji'], *pair.groups(), definition, recording))
for item in rows('phonetic-series.tsv','\t'):
    if item['kanji'] in kanji:
        db.execute('INSERT INTO family VALUES (?,?,?)', (item['component'], item['reading'], item['kanji']))
for filename in ('homophone-groups.tsv', 'kunyomi-groups.tsv'):
    for item in rows(filename,'\t'):
        for word in (item.get('words') or item.get('forms')).split('/'):
            db.execute('INSERT OR IGNORE INTO sounds VALUES (?,?)', (item['reading'],word))

# Store short, aligned examples only. Do not assign a sense to every variant
# in a combined headword. Require the actual written stem in the sentence.
particles = dict(ga_case='が', wo_case='を', ni_case='に', de_case='で', to_case='と', e_case='へ', kara_case='から')
for file in ['verbs.zip', 'particles.zip']:
    with zipfile.ZipFile(CACHE / file) as archive:
        for name in sorted(archive.namelist()):
            if not name.endswith('.xml'):
                continue
            reading, forms = Path(name).stem.split('-', 1)
            for sense in ET.fromstring(archive.read(name)).iter('sense'):
                for section in sense.findall('example_section'):
                    sentence = section.findtext('value') or ''
                    if not sentence or len(sentence)>45 or '<' in sentence:
                        continue
                    for verb in forms.split('・'):
                        if verb[:-1] not in sentence:
                            continue
                        if file == 'verbs.zip':
                            ruby = section.findtext('example_sentence') or ''
                            db.execute('INSERT INTO verbs VALUES (?,?,?,?)', (verb, reading, sentence, ruby))
                            continue
                        for case in section.findall('pattern_annotation/value/annotation/*'):
                            particle = particles.get(case.tag)
                            phrase = (case.findtext('text') or '').replace(' ','')
                            if not particle or not phrase.endswith(particle):
                                continue
                            start = int(case.findtext('textRange/start'))
                            end = int(case.findtext('textRange/end'))
                            if sentence[start:end] != phrase:
                                continue
                            role = (case.findtext('thematicRole') or '').split('｜')[-1]
                            db.execute('INSERT INTO cases VALUES (?,?,?,?,?,?,?)',
                                       (verb,reading,sentence,phrase,particle,role,case.tag))

# Compact English dictionary. Retain the common entries, study words, and
# selected place names. No third-party pitch, Spanish or audio data.
with gzip.open(CACHE / 'shirabe.gz') as stream:
    for line in stream:
        item = json.loads(line)
        if item['type'] != 'term':
            continue
        name = item['dictionary'] == 'jmnedict'
        word = item['headword']
        readings = [r['text'] for r in item['readings']]
        if not readings:
            continue
        if name:
            if not word.endswith(('県','都','府','市','区','駅')) or len(word)>6:
                continue
            if not any(t['code'] in ('place','station') for s in item['senses'] for t in s.get('scopedTags',[])):
                continue
        elif not (any(e.get('common') for e in item['expressions']) or any((word,r) in vocab for r in readings)):
            continue
        glosses = [', '.join(s['glosses'].get('eng',[])[:3]) for s in item['senses'] if not s.get('restrictions')]
        meaning = ' · '.join(g for g in glosses if g)[:240]
        if meaning:
            db.execute('INSERT INTO words VALUES (?,?,?,?,?)',
                       (word,'、'.join(readings),meaning,'Place' if name else 'Word',item['id']))
for table, col in [('words','word'),('words','reading'),('compounds','kanji'),('compounds','word'),('family','kanji'),('family','component'),('sounds','word'),('cases','verb'),('verbs','verb')]:
    db.execute(f'CREATE INDEX {table}_{col} ON {table}({col})')
db.commit()
db.execute('VACUUM')
print('rank pairs',len(rank_map))
for table in ['words','compounds','family','sounds','cases','verbs']:
    print(table,db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0])
print(db.execute('SELECT kind, COUNT(*) FROM words GROUP BY kind').fetchall())
assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
db.close()
(OUT / 'reference.db').write_bytes(path.read_bytes())
