"""Prepare private, immutable sidecars from a verified offline copy. No network."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
from PIL import Image, ImageOps

def sha(data):
    return hashlib.sha256(data).hexdigest()

def immutable(target, data):
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not target.exists():
        with tempfile.NamedTemporaryFile(dir=target.parent) as pending:
            pending.write(data)
            pending.flush()
            os.fsync(pending.fileno())
            try:
                os.link(pending.name, target)
            except FileExistsError:
                pass
    if target.is_symlink() or target.read_bytes() != data:
        raise ValueError("Conflicting immutable object")

def preview(image, edge, limit):
    copy = image.copy()
    copy.thumbnail((edge, edge), Image.Resampling.LANCZOS)
    for quality in (90, 85, 80, 75, 70):
        stream = io.BytesIO()
        copy.save(stream, "WEBP", quality=quality, method=6)
        data = stream.getvalue()
        if 0 < len(data) <= limit:
            with Image.open(io.BytesIO(data)) as check:
                check.load()
                if check.format != "WEBP" or check.size != copy.size:
                    raise ValueError("Invalid preview")
            return data, copy.size
    # For unusually dense art prefer a modest reduction in edge over lower quality.
    if edge > (400 if limit == 75000 else 960):
        return preview(image, edge - (16 if limit == 75000 else 48), limit)
    raise ValueError("Preview exceeds its byte budget")

def verified(root, row):
    path = root / row["path"]
    if path.resolve() != path or not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Invalid source path")
    data = path.read_bytes()
    if sha(data) != row["sha256"] or len(data) != row["bytes"]:
        raise ValueError("Original differs from backup")
    return data

def prepare(inventory, originals, output):
    originals, output = originals.resolve(), output.resolve()
    if originals.is_relative_to(output) or output.is_relative_to(originals):
        raise ValueError("Use separate roots")
    rows = inventory["objects"]
    if not rows or len({r["path"] for r in rows}) != len(rows):
        raise ValueError("Missing or duplicate inventory")
    for row in rows:
        verified(originals, row)
    pairs = []
    for row in rows:
        if row["referenced"] is False:
            continue
        if row["referenced"] is not True:
            raise ValueError("Missing reference decision")
        source = row["path"]
        with Image.open(io.BytesIO(verified(originals, row))) as raw:
            if getattr(raw, "n_frames", 1) != 1:
                raise ValueError("Review multiframe artwork")
            image = ImageOps.exif_transpose(raw).convert("RGBA")
        pair = []
        for preset, edge, cap in [("thumb",480,75000),("viewer",1200,300000)]:
            data, (width,height) = preview(image,edge,cap)
            key = f"derived/v1-{source.replace('/', '_')}-{preset}.webp"
            target = output / key
            if target.resolve() != target:
                raise ValueError("Unexpected output path")
            immutable(target,data)
            pair.append(dict(preset=preset, sourceSha256=row["sha256"], path=key, mime="image/webp",
                             bytes=len(data), width=width, height=height, sha256=sha(data)))
        pairs.append(dict(source=source, sha256=row["sha256"], previews=pair))
    if not pairs:
        raise ValueError("Empty backfill")
    manifest = json.dumps(pairs, sort_keys=True).encode()
    subprocess.run(["node","--input-type=module","-e", """
      import {checkDerivativePair} from './scripts/crowns-derivative-manifest.mjs';
      import {readFileSync} from 'node:fs';
      for (const row of JSON.parse(readFileSync(0,'utf8')))
        if (!checkDerivativePair(row.source,row.sha256,row.previews)) process.exit(1);
    """], input=manifest, check=True, cwd=Path(__file__).resolve().parents[2])
    for row in rows:
        verified(originals,row)
    immutable(output / "approved-pairs.json",manifest)
    return pairs

if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    for name in ("inventory","originals","output"):
        parser.add_argument(name,type=Path)
    args = parser.parse_args()
    pairs = prepare(json.loads(args.inventory.read_text()), args.originals, args.output)
    print("Verified pairs", len(pairs))
