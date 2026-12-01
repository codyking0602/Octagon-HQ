#!/usr/bin/env python3
"""Retry only original, current-week Football runs. Never mint owner authority."""
import datetime as dt
import json
import os
import re
import subprocess
from zoneinfo import ZoneInfo

SPORTS=("cfb","nfl")
MAX_ATTEMPTS=3

def week_of(now):
    local=now.astimezone(ZoneInfo("America/Chicago"))
    if local.weekday()==0:
        return local.date()+dt.timedelta(days=1) if local.hour>=21 else None
    return local.date()-dt.timedelta(days=(local.weekday()-1)%7)

def eligible(run, workflow, week, repo):
    if (run.get("head_repository") or {}).get("full_name")!=repo or run.get("status")!="completed":
        return False
    if run.get("conclusion") not in ("failure","timed_out","startup_failure") or run.get("run_attempt",1)>=MAX_ATTEMPTS:
        return False
    if run.get("event")!="push" or not re.fullmatch(r"[a-f0-9]{40}",run.get("head_sha","")):
        return False
    if workflow=="football-weekly-editorial-handoff.yml":
        return run.get("head_branch")=="main"
    return run.get("head_branch") in [f"editorial/{week}-{s}-spotlight" for s in SPORTS]

def current_handoff_paths(run, week, git):
    sha=run["head_sha"]
    # Only rerun an original single-commit, same-week manifest write.
    # Skip merges or any push whose current manifest is no longer identical.
    parents=git("show","-s","--format=%P",sha).strip().split()
    if len(parents)!=1:
        return set()
    paths=git("diff","--name-only",parents[0],sha).splitlines()
    allowed={f".football-editorial/{week}-{s}.json" for s in SPORTS}
    if not paths or not set(paths)<=allowed:
        return set()
    return set(paths) if all(git("rev-parse",f"{sha}:{p}").strip()==git("rev-parse",f"HEAD:{p}").strip() for p in paths) else set()

def same_current_handoff(run, week, git):
    return bool(current_handoff_paths(run, week, git))

def main():
    repo=os.environ["GITHUB_REPOSITORY"]
    week=week_of(dt.datetime.now(dt.timezone.utc))
    if week is None:
        print("Next week not open")
        return
    week=str(week)
    def api(path,*args):
        return subprocess.check_output(["gh","api",path,*args],text=True)
    def git(*args):
        return subprocess.check_output(["git",*args],text=True,stderr=subprocess.DEVNULL)
    for workflow in ("football-weekly-editorial-handoff.yml","asset-ingest.yml"):
        runs=json.loads(api(f"repos/{repo}/actions/workflows/{workflow}/runs?per_page=50"))["workflow_runs"]
        # If another run for the same branch is active, let its existing owner finish.
        active={r.get("head_branch") for r in runs if r.get("status")!="completed"}
        handled=set()
        for run in runs: # API orders newest first
            branch=run.get("head_branch")
            if branch in active:
                continue
            if workflow=="football-weekly-editorial-handoff.yml":
                if branch!="main" or run.get("event")!="push" or (run.get("head_repository") or {}).get("full_name")!=repo or not re.fullmatch(r"[a-f0-9]{40}",run.get("head_sha","")):
                    continue
                try:
                    paths=current_handoff_paths(run,week,git)
                except (subprocess.CalledProcessError,KeyError,ValueError):
                    continue
                if not paths or paths<=handled:
                    continue
                # Track each sport independently; a later successful NFL run
                # cannot hide a still-current failed CFB handoff.
                handled.update(paths)
            else:
                if branch in handled or branch not in [f"editorial/{week}-{s}-spotlight" for s in SPORTS]:
                    continue
                handled.add(branch)
            if not eligible(run,workflow,week,repo):
                continue
            try:
                if workflow=="asset-ingest.yml":
                    sha=json.loads(api(f"repos/{repo}/branches/{branch}"))["commit"]["sha"]
                    if sha!=run["head_sha"]:
                        comparison=json.loads(api(f"repos/{repo}/compare/{run['head_sha']}...{sha}"))
                        if comparison.get("status")!="ahead" or comparison.get("ahead_by")!=1:
                            continue
            except (subprocess.CalledProcessError,KeyError,ValueError):
                continue
            run_id=run["id"]
            if not isinstance(run_id,int):
                continue
            print(f"Retrying original {workflow} run {run_id} attempt {run['run_attempt']+1}")
            # GitHub retains original actor and commit SHA; do not dispatch a new owner action.
            api(f"repos/{repo}/actions/runs/{run_id}/rerun-failed-jobs","--method","POST")
if __name__=="__main__":
    main()
