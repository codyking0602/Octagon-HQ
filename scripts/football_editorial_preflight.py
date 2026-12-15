"""Preflight canonical Football editorial manifests; no network or writes."""
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit

def require(ok, message):
    if not ok:
        raise ValueError(message)

def obj(v):
    return isinstance(v, dict)

def nonblank(v):
    return isinstance(v, str) and bool(v.strip())

def https(v):
    return nonblank(v) and urlsplit(v).scheme == "https" and bool(urlsplit(v).hostname)

def kickoff(v):
    require(nonblank(v), "Missing kickoff")
    dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
    require(dt.tzinfo is not None, "Kickoff must include timezone")
    return dt

def validate_candidate_data(data, filename, partial=False):
    fields={"week_of","sport","candidates"}
    require(obj(data) and (set(data)==fields if partial else not set(data)-(fields|{"selection","preparation"})), "Unexpected manifest fields")
    week, sport = data.get("week_of"), data.get("sport")
    require(isinstance(week,str) and re.fullmatch(r"20\d{2}-\d{2}-\d{2}",week) and date.fromisoformat(week).weekday()==1, "Week must be Tuesday")
    require(sport in ("cfb","nfl") and filename==f"{week}-{sport}.json", "Manifest path/data mismatch")
    candidates = data.get("candidates")
    require(obj(candidates) and set(candidates)=={"players","games"}, "Exactly two candidate arrays")
    spotlight_only = sport=="cfb" and week >= "2026-12-08" and candidates["games"] == []
    for kind in ("players","games"):
        rows = candidates[kind]
        require(isinstance(rows,list) and (len(rows)<=5 if partial else (len(rows)==5 or (spotlight_only and kind=="games" and len(rows)==0))) and all(obj(row) for row in rows), f"Invalid {kind} count")
        require(all(isinstance(row.get("id"),str) and re.fullmatch(r"[a-z0-9][a-z0-9-]{0,79}",row["id"]) and nonblank(row.get("summary")) for row in rows), f"Invalid {kind} identity/summary")
        require(len({row["id"] for row in rows})==len(rows), f"Duplicate {kind}")
        for row in rows:
            fields = ("name","team","position") if kind=="players" else ("away_team","home_team")
            require(all(nonblank(row.get(k)) for k in fields), f"Incomplete {kind} identity")
            if kind=="games":
                require(row["away_team"]!=row["home_team"], "Teams must differ")
                kickoff_at=kickoff(row.get("kickoff_at"))
                if week >= "2026-12-15":
                    require(kickoff_at.astimezone(ZoneInfo("America/Chicago")).date()>=date.fromisoformat(week), "Game kickoff predates editorial week")
            if week >= "2026-12-15":
                urls=re.findall(r"https://[^\s<>]+",row["summary"])
                require(any(https(url) and urlsplit(url).path not in ("","/") and not urlsplit(url).username and not urlsplit(url).password for url in urls), "Candidate needs a specific HTTPS source in summary")
        if week >= "2026-12-15":
            normalize=lambda value: " ".join(value.casefold().split())
            keys=[(normalize(row["name"]),normalize(row["team"])) if kind=="players"
                  else tuple(sorted((normalize(row["home_team"]),normalize(row["away_team"])))) for row in rows]
            require(len(set(keys))==len(keys), f"Duplicate {kind} identities")
    return week,sport,candidates,spotlight_only

def validate_research_checkpoint(data, filename):
    """A partial research checkpoint has no approval or preparation authority."""
    validate_candidate_data(data, filename, partial=True)

def validate(data, filename):
    week,sport,candidates,spotlight_only=validate_candidate_data(data, filename)
    choice = data.get("selection")
    if choice is not None:
        require(obj(choice) and set(choice)=={"player_id","game_id"}, "Invalid selection shape")
        player = next((r for r in candidates["players"] if r["id"]==choice["player_id"]),None)
        game = next((r for r in candidates["games"] if r["id"]==choice["game_id"]),None)
        require(player is not None and (game is not None or (spotlight_only and choice["game_id"] is None)), "Selection must match staged IDs")
    prep = data.get("preparation")
    if prep is None:
        return
    require(choice is not None and obj(prep) and set(prep)=={"spotlight","game","editorial"} and obj(prep["spotlight"]) and obj(prep["editorial"]) and (obj(prep["game"]) or (spotlight_only and prep["game"] is None)), "Preparation requires exact selected content")
    if week < "2026-10-27":
        return  # Preserve historical editorial contract.
    spot, matchup, editorial = prep["spotlight"],prep["game"],prep["editorial"]
    if "gotw_correction" in editorial:
        correction=editorial["gotw_correction"]
        require(sport=="nfl" and week>="2026-12-15" and obj(correction) and
                set(correction)=={"previous_game_id","reason"} and
                isinstance(correction["previous_game_id"],str) and
                re.fullmatch(r"[a-z0-9][a-z0-9-]{0,79}",correction["previous_game_id"]) and
                correction["previous_game_id"]!=choice["game_id"] and
                all(row["id"]!=correction["previous_game_id"] for row in candidates["games"]) and
                nonblank(correction["reason"]) and len(correction["reason"].strip())>=20,
                "Explicit NFL correction must identify the replaced selected game and reason")
    require(all(spot.get(k)==player[k] for k in ("name","team","position")), "Spotlight does not match selected player")
    require(all(nonblank(spot.get(k)) for k in ("result","measurements")), "Spotlight result/measurements missing")
    require(isinstance(spot.get("team_color"),str) and re.fullmatch(r"#[0-9a-fA-F]{6}",spot["team_color"]), "Invalid team color")
    link=spot.get("highlight_url")
    require(https(link), "Direct YouTube highlight required")
    parsed=urlsplit(link)
    direct=(parsed.hostname=="youtu.be" and re.fullmatch(r"/[A-Za-z0-9_-]{11}",parsed.path)) or (parsed.hostname in ("www.youtube.com","youtube.com") and (re.fullmatch(r"/shorts/[A-Za-z0-9_-]{11}",parsed.path) or (parsed.path=="/watch" and re.search(r"(?:^|&)v=[A-Za-z0-9_-]{11}(?:&|$)",parsed.query))))
    require(direct,"Direct YouTube video ID required")
    require(https(spot.get("photo_source")) and urlsplit(spot["photo_source"]).hostname in {"a.espncdn.com","espncdn.com","cdn.espn.com","www.espn.com"}, "Approved ESPN photo required")
    require(spot.get("photo_kind") in ("action","portrait","manual"),"Invalid photo kind")
    require(spot.get("photo_asset_path")==f"/assets/football/weekly/{week}/{sport}/spotlight.webp","Noncanonical photo path")
    stats=spot.get("stats")
    require(isinstance(stats,list) and len(stats)==4 and all(obj(s) and nonblank(s.get("label")) and nonblank(s.get("value")) for s in stats),"Exactly four nonblank stats")
    require(len({s["label"].strip().upper() for s in stats})==4,"Duplicate Spotlight stat labels")
    if spotlight_only:
        require(matchup is None and editorial.get("breakdown", False) is None, "Spotlight-only must not include matchup or breakdown")
        sources=editorial.get("source_urls")
        require(isinstance(sources,list) and len(set(s for s in sources if https(s)))>=2 and all(https(s) for s in sources),"Two distinct secure source URLs required")
        return
    require(all(matchup.get(k)==game[k] for k in ("away_team","home_team")) and kickoff(matchup.get("kickoff_at"))==kickoff(game["kickoff_at"]),"GOTW differs from owner choice")
    require(not set(matchup)&{"header_asset_path","header_photo_sources","header_storage_path"},"GOTW art is owner-only")
    if week >= "2026-12-01":
        pattern=r"\d{1,2}-\d{1,2}(?:-\d{1,2})?" if sport=="nfl" else r"\d{1,2}-\d{1,2}"
        for side in ("away","home"):
            record=matchup.get(side+"_record")
            require(isinstance(record,str) and re.fullmatch(pattern,record),f"Missing or invalid sourced {side}_record")
            if sport=="cfb":
                rank=matchup.get(side+"_rank")
                require(matchup.get("ranking_source")=="AP" and side+"_rank" in matchup and (rank is None or type(rank) is int and 1<=rank<=25),"CFB AP rank or explicit null required")
    sources=editorial.get("source_urls")
    require(isinstance(sources,list) and len(set(s for s in sources if https(s)))>=2 and all(https(s) for s in sources),"Two distinct secure source URLs required")
    breakdown=editorial.get("breakdown")
    require(obj(breakdown) and set(breakdown)=={"setup","things","bottom_line"},"Locked GOTW sections required")
    setup,things,bottom=breakdown["setup"],breakdown["things"],breakdown["bottom_line"]
    require(isinstance(setup,list) and len(setup)==1 and nonblank(setup[0]) and len(setup[0].strip())>=40,"One researched Setup paragraph required")
    require(isinstance(things,list) and len(things)==3 and all(obj(t) and set(t)=={"title","body"} and nonblank(t["title"]) and nonblank(t["body"]) and len(t["body"].strip())>=35 for t in things),"Exactly three titled Things That Matter")
    require(nonblank(bottom) and len(bottom.strip())>=40,"Bottom Line must be one researched string")

if __name__=="__main__":
    import argparse
    import json
    from pathlib import Path
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest",type=Path)
    parser.add_argument("--research",action="store_true")
    args=parser.parse_args()
    data=json.loads(args.manifest.read_text(encoding="utf-8"))
    (validate_research_checkpoint if args.research else validate)(data,args.manifest.name)
    print("Validated "+str(args.manifest))
