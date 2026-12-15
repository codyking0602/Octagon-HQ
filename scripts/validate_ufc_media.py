#!/usr/bin/env python3
"""Fail closed for new or modified local UFC role files; preserve exact legacy bytes."""
import hashlib
import json
import re
from io import BytesIO
from pathlib import Path

from PIL import Image

if __package__:
    from .ufc_thumb_rejections import source_thumb_blob_is_rejected
else:
    from ufc_thumb_rejections import source_thumb_blob_is_rejected

ROOT = Path(__file__).resolve().parents[1]
ROLE = re.compile(r"^(.+)-(thumb|spotlight)\.(webp|png|jpe?g)$", re.IGNORECASE)
CANONICAL = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*-(thumb|spotlight)\.webp$")


def blob_id(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def has_lossless_webp(data):
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return False
    cursor = 12
    while cursor + 8 <= len(data):
        tag = data[cursor:cursor+4]
        size = int.from_bytes(data[cursor+4:cursor+8], "little")
        if cursor + 8 + size > len(data):
            return False
        if tag == b"VP8L":
            return True
        cursor += 8 + size + (size % 2)
    return False


def validate_role_bytes(name, data):
    if not CANONICAL.fullmatch(name):
        raise ValueError("new role files require canonical lowercase WebP names")
    if not has_lossless_webp(data):
        raise ValueError("role file must use lossless WebP")
    if name.endswith("-thumb.webp") and source_thumb_blob_is_rejected(data):
        raise ValueError("previously visually rejected thumbnail bytes")
    with Image.open(BytesIO(data)) as image:
        if image.format != "WEBP":
            raise ValueError("not a WebP")
        w, h = image.size
        if name.endswith("-thumb.webp"):
            if w != h or min(w, h) < 320:
                raise ValueError("thumbnail must be square and at least 320px")
        elif w < 626 or h < 800:
            raise ValueError("new spotlight must be at least 626x800")
        alpha = image.convert("RGBA").getchannel("A")
        low, high = alpha.getextrema()
        if low != 0 or high < 128:
            raise ValueError("missing genuine visible transparent cutout")
        # Do not pretend this proves a correct face or a clean source; the
        # acquisition processor and exact-head rendered review remain mandatory.
        if not alpha.getbbox():
            raise ValueError("empty cutout")


def audit(root=ROOT):
    directory = root / "public/assets/fighters"
    baseline = json.loads((root / "docs/audits/ufc-media-pr8-baseline.json").read_text())
    errors = []
    unchanged = checked = 0
    for path in sorted(directory.iterdir()):
        if not path.is_file():
            continue
        if path.name.lower().endswith(".home.webp"):
            errors.append(f"{path.name}: retired Home role must not be recreated")
            continue
        if not ROLE.fullmatch(path.name):
            continue
        data = path.read_bytes()
        # One inherited exact rejected blob is left pending, not approved.
        # Never permit a rejected blob to be introduced at another path.
        if path.name.lower().endswith("-thumb.webp") and source_thumb_blob_is_rejected(data):
            if path.name == "akbar-abdullaev-thumb.webp" and blob_id(data) == "d0b8ce5cb683f1f69553a80c0fc6eb83e62c4de2":
                print(f"Pending legacy visual rejection: {path.name}; not approved for prep")
                continue
            errors.append(f"{path.name}: previously rejected thumbnail")
            continue
        if baseline["blobs"].get(path.name) == blob_id(data):
            unchanged += 1
            continue
        try:
            validate_role_bytes(path.name, data)
            checked += 1
        except (ValueError, OSError) as exc:
            errors.append(f"{path.name}: {exc}")
    print(f"UFC media: {unchanged} unchanged accepted legacy/approved assets; {checked} new or updated role assets checked")
    print("Documented legacy source holds: " + ", ".join(name for name in baseline["unresolvedThumbs"]
          if (directory / name).is_file() and baseline["blobs"].get(name) == blob_id((directory / name).read_bytes())))
    return errors


if __name__ == "__main__":
    failures = audit()
    if failures:
        raise SystemExit("\n".join(failures))
