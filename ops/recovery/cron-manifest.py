"""Fingerprint a streamed archive or its independent restore receipt without logging rows."""
import csv
import hashlib
import json
import sys

csv.field_size_limit(32 * 1024 * 1024)
digest = hashlib.sha256()
reader = csv.DictReader(sys.stdin)
last = count = 0
for row in reader:
    raw = row.get("archived_row")
    run = int(json.loads(raw)["runid"] if raw else row["runid"])
    checksum = row["row_sha256"]
    if run <= last or len(checksum) != 64:
        raise ValueError("Unordered or invalid archive")
    if raw and hashlib.sha256(raw.encode()).hexdigest() != checksum:
        raise ValueError("Source checksum mismatch")
    digest.update(f"{run},{checksum}\n".encode())
    last = run
    count += 1
    if raw:
        if count == 1:
            writer = csv.DictWriter(sys.stdout, fieldnames=reader.fieldnames, lineterminator="\n")
            writer.writeheader()
        writer.writerow(row)
if not count:
    raise ValueError("Empty archive")
with open(sys.argv[1], "w", encoding="utf8") as output:
    json.dump(dict(cutoff=sys.argv[2], rows=count, last=last, sha256=digest.hexdigest()), output)
