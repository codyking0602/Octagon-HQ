import {it,expect} from 'vitest';
import {makeFixtures,nativeFixtureResult} from './premier-weekly-edge-fixtures';
it('constructs every isolated CI board from public repo banks only',()=>{
 const rows=makeFixtures();
 expect(rows).toHaveLength(48);
 expect(new Set(rows.map(r=>r.board.setupKey)).size).toBe(48);
 expect(rows.every(r=>r.actions.length>0)).toBe(true);
});
it('plays every fixture through native runtime before any HTTP proof',()=>{
 for(const f of makeFixtures())expect(nativeFixtureResult(f),f.sport+'/'+f.league+'/'+f.game).toBeGreaterThan(0);
},60000);
