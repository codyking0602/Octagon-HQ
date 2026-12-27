import test from "node:test";
import assert from "node:assert/strict";
import {compareMadden,canonicalize,flagDevelopmentProfiles} from "./nfl-madden-review.mjs";
const make=(id,overall,team="Buffalo Bills",speed=85)=>({
 id,firstName:"Sample",lastName:id,overallRating:overall,
 team:{label:team},position:{id:"WR"},stats:{speed:{value:speed}}
});
const rows=(s)=>Array.from({length:1750},(_,i)=>make(String(i),i===0?s.overall:80,i===0?s.team:"Buffalo Bills",i===0?s.speed:85));
const base=canonicalize(rows({overall:84,team:"Buffalo Bills",speed:85}),"2026-10-27T12:00:00Z");
test("weekly EA changes are review flags only, thresholds are inclusive",()=>{
 const now=canonicalize(rows({overall:87,team:"Miami Dolphins",speed:90}),"2026-10-29T12:00:00Z");
 const result=compareMadden(base,now);
 assert.equal(result.flags.length,1);
 assert.equal(result.flags[0].overallDelta,3);
 assert.equal(result.flags[0].attributeDeltas,undefined);
 assert.equal(result.rosterHints.length,1);
 assert.equal(result.gradeChangesApplied,0);
});
test("only overall rating moves of 2 or more trigger",()=>{
 const result=compareMadden(base,canonicalize(rows({overall:86,team:"Buffalo Bills",speed:89}),"2026-10-29"));
 assert.equal(result.flags.length,1);
 assert.equal(result.flags[0].overallDelta,2);
 assert.equal(result.rosterHints.length,0);
 const attributeOnly=compareMadden(base,canonicalize(rows({overall:84,team:"Buffalo Bills",speed:99}),"2026-10-29"));
 assert.equal(attributeOnly.flags.length,0);
});
test("cannot compare incomplete or duplicate Madden census",()=>{
 assert.throws(()=>canonicalize([make("a",80)],"now"),/incomplete/);
 const duplicate=rows({overall:84,team:"Buffalo Bills",speed:85});duplicate[1].id=duplicate[0].id;
 assert.throws(()=>canonicalize(duplicate,"now"),/Duplicate/);
});
test("biweekly development independently checks aging risk and HQ grade drift",()=>{
 const profiles=[
   {id:"LAR|QB|vet",name:"Veteran",team:"LAR",family:"QB",ageAtCalibration:36,gradeAtCalibration:80,declinePct:20,breakoutPct:17,improvePct:24},
   {id:"BUF|WR|sample0",name:"Sample 0",team:"BUF",family:"WR",ageAtCalibration:23,gradeAtCalibration:81,declinePct:20,breakoutPct:5,improvePct:38}
 ];
 const r=flagDevelopmentProfiles(profiles,[{name:"Sample 0",team:"Buffalo Bills",overallDelta:2}],
   [{team:"LAR",player:"Veteran",grade:83}], [{team:"BUF",player:"Sample 0",draftYear:2025}]);
 assert.equal(r.candidates.length,2);
 assert.ok(r.candidates[0].reasons.includes("aging-player-low-decline-probability"));
 assert.ok(r.candidates[0].reasons.includes("hq-grade-changed-since-development-calibration"));
 assert.ok(r.candidates[1].reasons.includes("madden-overall-change-2plus"));
 assert.equal(r.firstTwoSeasonsScreened,1);
});

import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
test("restore real rolling checkpoint without extracting over the locked fallback",()=>{
  const workflow=readFileSync(".github/workflows/wheel-nfl-production-review.yml","utf8");
  const step=workflow.split("Restore prior biweekly Madden checkpoint")[1].split("      - name:")[0];
  const restore=step.split("run: |")[1];
  const cwd=mkdtempSync(join(tmpdir(),"madden-restore-"));
  try {
    const dir=join(cwd,"tmp/wheel-monitor/madden");
    mkdirSync(dir,{recursive:true});
    for(const name of ["baseline","rolling-baseline"]) writeFileSync(join(dir,name+".json"),"locked");
    // Model gh's exclusive extraction into the workflow's actual destination.
    const shell=`
      GITHUB_REPOSITORY=fixture/repo
      jq(){ printf '123'; }
      gh(){
        if [[ "$1" == api ]]; then echo '{}'; return; fi
        [[ "$1" == run && "$2" == download && "$3" == 123 ]] || exit 7
        mkdir -p "\${!#}"
        (set -C; printf checkpoint > "\${!#}/rolling-baseline.json")
      }
    `;
    execFileSync("bash",["-c",shell+restore],{cwd,stdio:"pipe"});
    assert.equal(readFileSync(join(dir,"rolling-baseline.json"),"utf8"),"checkpoint");
    assert.equal(readFileSync(join(dir,"baseline.json"),"utf8"),"locked");
  } finally { rmSync(cwd,{recursive:true,force:true}); }
});
