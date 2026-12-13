import { describe, expect, it } from "vitest";
import { crownsExperience } from "./crownsExperience";
describe("Crowns signature presentation", () => {
  it("uses the actual catalog series rather than guessing from subject names", () => {
    expect(crownsExperience({series:"lunar",family:"eclipse",rarity:"signature"})).toEqual({theme:"lunar",tier:"signature"});
    expect(crownsExperience({series:"dreamscape",family:"nova",rarity:"premium"})).toEqual({theme:"dreamscape",tier:"premium"});
    for(const theme of ["classic","nova","eclipse"]) expect(crownsExperience({series:theme+"-base",rarity:"standard"})).toEqual({theme,tier:"base"});
    expect(crownsExperience({series:"future-insert",family:"classic"}).theme).toBe("classic");
    expect(crownsExperience({series:"four-nations",family:"eclipse"}).theme).toBe("four-nations");
  });
  it("uses the selected edition's explicit serial designation, not the subject ordinal", () => {
    expect(crownsExperience({series:"lunar",rarity:"ultra_rare",serialLimit:5}).tier).toBe("ultra");
    expect(crownsExperience({series:"crown-jewel",serialLimit:1})).toEqual({theme:"crown-jewel",tier:"one-of-one"});
    expect(crownsExperience({series:"nova-base",signatureOneOfOne:true}).tier).toBe("one-of-one");
    expect(crownsExperience({series:"the-one-the-only"}).tier).toBe("base");
    expect(crownsExperience()).toEqual({theme:"neutral",tier:"base"});
  });
});
