#!/usr/bin/env python3
"""Audit actual pixels for every NBA game's eligible player portrait inventory.

HTTP 200 / valid NBA IDs are not proof of a real portrait: the official
headshot endpoint sometimes serves an identical gray silhouette to multiple
identities. Download and inspect each eligible player's actual bytes instead.
"""
import concurrent.futures
import hashlib
import io
from pathlib import Path
import json
import sys
import time
import urllib.request
import urllib.error
import threading
from collections import defaultdict
from PIL import Image

MANIFEST = "nba-photo-audit-manifest.json"
REPORT = "nba-photo-audit-report.json"
PHONE_CACHE = Path("scripts/nba-portrait-phone/audited")
PHONE_CACHE_MANIFEST = "nba-photo-audit-browser-manifest.json"
WIKI_RATE_LOCK = threading.Lock()
WIKI_NEXT_REQUEST = [0.0]

def fetch_image(entry):
    url = entry["url"]
    if not url:
        return dict(entry, status="no-photo", reason="missing portrait URL")
    error = None
    for retry in range(4):
        try:
            is_wiki = "wikimedia.org" in url
            request = urllib.request.Request(url, headers={
                # Commons needs a descriptive client; retain the established
                # browser-compatible request for NBA and editorial CDNs.
                "User-Agent": ("OctagonHQ-photo-integrity-audit/1.0 (https://octagon.hq-app.workers.dev)"
                               if is_wiki else "Mozilla/5.0 (compatible; OctagonHQ-photo-integrity-audit/1.0)"),
                "Accept": "image/webp,image/png,image/jpeg,image/*",
            })
            def download():
                with urllib.request.urlopen(request, timeout=18) as response:
                    return response.read(8 * 1024 * 1024), response.status

            if is_wiki:
                # A single in-flight Commons request, and one shared cooldown
                # across all workers. A 429 is not proof of a missing portrait.
                # Never shorten the server's Retry-After or skip pixel checks.
                with WIKI_RATE_LOCK:
                    delay = max(0, WIKI_NEXT_REQUEST[0] - time.monotonic())
                    if delay > 120:
                        return dict(entry, status="unavailable", reason="Commons cooldown exceeds audit retry budget")
                    if delay:
                        time.sleep(delay)
                    try:
                        content, status = download()
                    except urllib.error.HTTPError as exc:
                        if exc.code == 429:
                            try:
                                retry_after = float(exc.headers.get("Retry-After", "0"))
                            except (ValueError, TypeError):
                                retry_after = 0
                            WIKI_NEXT_REQUEST[0] = time.monotonic() + max(30 * (retry + 1), retry_after)
                        raise
                    finally:
                        WIKI_NEXT_REQUEST[0] = max(WIKI_NEXT_REQUEST[0], time.monotonic() + 4)
            else:
                content, status = download()
            with Image.open(io.BytesIO(content)) as img:
                img.load()
                size = img.size
                thumb = img.convert("RGBA").resize((80, 60))
                px = list(thumb.getdata())
                visual_hash = hashlib.sha256(thumb.tobytes()).hexdigest()
                distinct_colors = len(set(px))
            visible = [p for p in px if p[3] >= 110]
            gray = sum(1 for r,g,b,_ in visible
                if 112 <= r <= 195 and max(r,g,b)-min(r,g,b) <= 12)
            flat_fraction = gray / max(1, len(visible))
            if len(visible) < 40 or min(size) < 64:
                category = "no-photo"
                reason = "image is too small or has insufficient visible pixels"
            elif distinct_colors < 12:
                category = "blank"
                reason = "image has too few distinct pixel colors"
            elif flat_fraction >= .68:
                category = "silhouette"
                reason = f"flat gray body/image ({flat_fraction:.0%} of visible pixels)"
            else:
                category = "image"
                reason = ""
            if category == "image" and __import__("os").environ.get("NBA_PHONE_FIXTURE") == "1":
                # Preserve actual audited pixels locally for deterministic
                # headless Chrome rendering. This is a test-only cache, never
                # a production photo URL or a checked-in redistribution.
                PHONE_CACHE.mkdir(parents=True, exist_ok=True)
                with Image.open(io.BytesIO(content)) as original:
                    filename = hashlib.sha256(url.encode("utf-8")).hexdigest() + ".png"
                    original.convert("RGBA").save(PHONE_CACHE / filename, "PNG")
            return dict(entry, status=category, reason=reason,
                http=status, imageSize=list(size), bytes=len(content),
                flatGrayFraction=round(flat_fraction, 4),
                sha256=hashlib.sha256(content).hexdigest(),
                visualHash=visual_hash, distinctColors=distinct_colors)
        except urllib.error.HTTPError as exc:
            error = str(exc)
            if exc.code == 429 and "wikimedia.org" in url:
                # The shared cooldown set above governs the next attempt.
                continue
            if exc.code == 429 and retry < 3:
                try:
                    retry_after = float(exc.headers.get("Retry-After", "0"))
                except ValueError:
                    retry_after = 0
                time.sleep(min(20, max(2.5 * (retry + 1), retry_after)))
            else:
                time.sleep(.4 * (retry + 1))
        except Exception as exc:
            error = str(exc)
            time.sleep(.4 * (retry+1))
    return dict(entry, status="unavailable", reason=error or "unknown retrieval error")

def main():
    with open(MANIFEST, encoding="utf-8") as f:
        entries = json.load(f)
    if len(entries) != len({x["name"] for x in entries}):
        raise SystemExit("Duplicate names in source manifest; identity binding is ambiguous")
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as executor:
        results = list(executor.map(fetch_image, entries))
    fingerprints = defaultdict(list)
    for item in results:
        if item.get("visualHash"):
            fingerprints[item["visualHash"]].append(item)
    for duplicates in fingerprints.values():
        if len(duplicates) > 1:
            for item in duplicates:
                item["status"] = "duplicate-image"
                item["reason"] = "identical image served for: " + ", ".join(sorted(x["name"] for x in duplicates))
    bad = [x for x in results if x["status"] != "image"]
    report = dict(total=len(results), verified=len(results)-len(bad),
                  needsAttention=bad, entries=results)
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"NBA photo audit: {report['verified']}/{report['total']} eligible players have distinct decodable non-placeholder images")
    for item in bad:
        print(f"PHOTO ISSUE: {item['name']} NBA_ID={item['nbaId']} [{item['status']}] {item['reason']}")
    if not bad and __import__("os").environ.get("NBA_PHONE_FIXTURE") == "1":
        cached = {row["url"]: str(PHONE_CACHE / (
            hashlib.sha256(row["url"].encode("utf-8")).hexdigest() + ".png"))
            for row in results}
        with open(PHONE_CACHE_MANIFEST, "w", encoding="utf-8") as f:
            json.dump(cached, f, indent=2)
    if bad:
        print(f"FAIL: {len(bad)} portraits must be remedied or excluded before calling photo coverage verified.")
        sys.exit(1)
    print("PASS: every eligible player image decoded and screened for blanks, gray placeholders and visual duplicates; human identity still requires editorial/source evidence")

if __name__ == "__main__":
    main()
