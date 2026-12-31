"""Offline materialization of v1 history. No output to logs or source control."""
import datetime, hashlib, json, sqlite3, sys, zipfile, os
from pathlib import Path
def fingerprint(value):
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def extract(path):
    db=sqlite3.connect(':memory:')
    db.deserialize(zipfile.ZipFile(path).read('weekly-bank-evidence-v3.sqlite'))
    windows=json.loads(Path(__file__).with_name('windows.json').read_text())
    result=[]
    for window in windows:
        for slot in range(12*len(window['leagues'])):
            rows=db.execute('select item_id,fact_key from sealed_item where version=? and slot=?',(window['version'],slot)).fetchall()
            if not rows: raise ValueError('missing usage')
            day=datetime.date.fromisoformat(window['anchor'])+datetime.timedelta(days=7*slot)
            result.append(dict(version=window['version'],digest=window['digest'],slot=slot,day=str(day),
                               keys=sorted(set(fingerprint(x) for pair in rows for x in pair))))
    # Frozen pre-Premier history has no reliable dates. Rank it after unused rows.
    keys=[fingerprint(r[0]) for r in db.execute("select id from reservation where reason='frozen_published_history'")]
    result.append(dict(day='0001-01-01',keys=keys))
    return result
if __name__=='__main__':
    os.umask(0o077)
    path=Path(sys.argv[2]).resolve()
    if path.is_relative_to(Path(__file__).resolve().parents[2]): raise ValueError('private directory required')
    with path.open('x') as out: json.dump(extract(sys.argv[1]),out)
