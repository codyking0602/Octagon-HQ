#!/usr/bin/env python3
"""Check a retry of the ORIGINAL trusted Football asset run, not arbitrary PRs."""
import json
import os
import re
import subprocess
from pathlib import Path
from PIL import Image

def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()

def scope(branch, manifest, changed, paths):
    match=re.fullmatch(r"editorial/(20\d{2}-\d{2}-\d{2})-(cfb|nfl)-spotlight",branch)
    if not match:
        return None
    week,sport=match.groups()
    dest=f"public/assets/football/weekly/{week}/{sport}/spotlight.webp"
    if (manifest.get("kind"),manifest.get("week_of"),manifest.get("sport"),manifest.get("destination"))!=("football-spotlight",week,sport,dest):
        return None
    if len(paths)!=1 or set(changed)!={paths[0],dest}:
        return None
    return dest

def main():
    if int(os.environ.get("GITHUB_RUN_ATTEMPT","1"))<2:
        return
    branch=os.environ["GITHUB_REF_NAME"]
    original=os.environ["GITHUB_SHA"]
    if not re.fullmatch(r"editorial/20\d{2}-\d{2}-\d{2}-(cfb|nfl)-spotlight",branch):
        return
    if not re.fullmatch(r"[a-f0-9]{40}",original):
        raise ValueError("Invalid original asset run SHA")
    if git("rev-parse","HEAD")==original:
        return
    if subprocess.run(["git","merge-base","--is-ancestor",original,"HEAD"]).returncode:
        raise ValueError("Retry branch not descended from original manifest")
    # Only resume one generated commit from the original manifest; reject
    # unrelated branch edits and do not give arbitrary PRs merge authority.
    if git("rev-list","--count",f"{original}..HEAD")!="1":
        raise ValueError("Retry branch has unrelated commits")
    paths=[p for p in git("ls-tree","-r","--name-only",original,"--",".asset-ingest").splitlines() if p.endswith(".json")]
    if len(paths)!=1:
        raise ValueError("Original run does not contain exactly one manifest")
    spec=json.loads(git("show",f"{original}:{paths[0]}"))
    changed=git("diff","--name-only",original,"HEAD").splitlines()
    dest=scope(branch,spec,changed,paths)
    if not dest or Path(paths[0]).exists() or not Path(dest).is_file():
        raise ValueError("Resumed asset scope does not match original manifest")
    # The original workflow generated this file. Re-check format and geometry.
    with Image.open(dest) as im:
        if im.format!="WEBP" or im.size!=(720,900):
            raise ValueError("Resumed asset fails WebP size gate")
        im.verify()
    print(dest)
if __name__=="__main__":
    main()
