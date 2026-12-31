"""Offline, metadata-only import. Never export sealed_item, reservation or answer columns."""
import csv, io, json, hashlib, sqlite3, sys, zipfile
from pathlib import Path
root = Path(__file__).parent
def digest(x):
    return hashlib.sha256(x).hexdigest()
def family(value):
    return digest(value.encode())[:24] if value else ''
def load(folder):
    archives = {}
    def read(pattern, member):
        path, = folder.rglob(pattern)
        archives[path.name] = digest(path.read_bytes())
        return zipfile.ZipFile(path).read(member)
    db = sqlite3.connect(':memory:')
    db.deserialize(read('HQ-Weekly-Bank-Integrated-Evidence-v3.zip','weekly-bank-evidence-v3.sqlite'))
    assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
    sources, rows = [], []
    def add(league,game,item,bucket,status,factual,key,path,sha,commit):
        source = [path,sha,commit]
        if source not in sources:
            sources.append(source)
        rows.append([league,game,item,bucket,status,factual,family(key),sources.index(source)])
    for row in db.execute('select league,game,item_id,bucket,disposition,factual_status,fact_family,source_file,source_blob_sha,source_ref from editorial order by league,game,item_id'):
        add(*row)
    m = read('the_hq_phase3b_millionaire_audit.zip','millionaire_standard_editorial_ledger.csv')
    for r in csv.DictReader(io.StringIO(m.decode())):
        add(r['league'],'millionaire',r['canonical_content_id'],r['existing_difficulty'].lower(),r['disposition'],
            'CERTIFIED' if r['factual_certified']=='True' else 'INCOMPLETE',r['semantic_fact_family'],r['source_file'],None,r['source_commit'])
    assert len(rows)==2992 and len(set((r[0],r[1],r[2]) for r in rows))==2992
    assert all(isinstance(r[2],str) and r[2] and not any(x.isspace() for x in r[2]) for r in rows)
    (root/'sources.json').write_text(json.dumps(dict(archives=archives,sources=sources),indent=2)+'\n')
    for game in sorted(set(r[1] for r in rows)):
        with (root/(game+'.tsv')).open('w') as stream:
            stream.write('league\tgame\tid\tgroup\tdisposition\tfactual\tfamily\tsource\n')
            for row in sorted(rows):
                if row[1]==game:
                    stream.write('\t'.join(map(str,row))+'\n')
if __name__=='__main__':
    load(Path(sys.argv[1]))
