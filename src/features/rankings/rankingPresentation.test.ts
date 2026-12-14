import { describe, expect, it } from "vitest";
import { allTime } from "./rankingModel";
import { isYouTubeVideoUrl } from "../../lib/youtubeVideoUrl";
import { profileSignatureFightUrls } from "./profileSignatureFightUrls";
import {
  resolveProfileWatchAction,
  resolveWatchMomentAction,
} from "./rankingPresentation";

describe("ranking profile watch actions", () => {
  const actions = allTime.map((fighter) => ({
    fighter,
    action: resolveProfileWatchAction(fighter.slug),
  }));

  it("provides a direct public signature fight for every ranked profile", () => {
    expect(Object.keys(profileSignatureFightUrls)).toHaveLength(allTime.length);
    expect(actions.filter(({ action }) => action?.source === "signature")).toHaveLength(allTime.length);
    expect(actions.filter(({ action }) => action?.source === "watch-moment")).toHaveLength(0);
    expect(actions.filter(({ action }) => action === null)).toHaveLength(0);
  });

  it("uses the reviewed RDA and Joshua Van media destinations", () => {
    expect(resolveProfileWatchAction("rafael-dos-anjos")).toMatchObject({
      source: "signature",
      url: "https://youtu.be/PQhcgZ4uulQ?is=ih4Qv5lsthLNKgkS",
    });
    expect(resolveWatchMomentAction("rafael-dos-anjos")?.url).toBe(
      "https://youtube.com/shorts/L7CYUtF5RQM?is=TomljbeaWRIB7BRV",
    );
    expect(resolveProfileWatchAction("joshua-van")).toMatchObject({
      source: "signature",
      url: "https://youtu.be/nwO2UPz7p28?is=YgmgRj5wjPQQuw8i",
    });
    expect(resolveWatchMomentAction("joshua-van")?.url).toBe(
      "https://youtube.com/shorts/owyAiZa33XY?is=vNNc2me-zGbAnNZ3",
    );
    expect(resolveProfileWatchAction("natalia-silva")).toMatchObject({
      source: "signature",
      url: "https://youtu.be/E-UiQ6go8gg?is=akiwYYjzjt2EIfTo",
    });
    expect(resolveWatchMomentAction("natalia-silva")).toMatchObject({
      source: "watch-moment",
      label: "Watch Moment",
      url: "https://youtube.com/shorts/TifIqSRo9_o?is=qzR-PQaz55qb05YI",
    });
  });

  it("uses the owner-approved Lopes moment and full-fight destinations", () => {
    expect(resolveWatchMomentAction("diego-lopes")).toMatchObject({
      source: "watch-moment",
      url: "https://youtube.com/shorts/_ifTsrtDYxA?si=OvlZpKEn_lHGmzmK",
    });
    expect(resolveProfileWatchAction("diego-lopes")).toMatchObject({
      source: "signature",
      url: "https://youtu.be/0FlMvfWELZ8?si=9VdI8hx1btujIFlz",
    });
  });

  it("never routes a signature-fight action to UFC Fight Pass search", () => {
    actions.forEach(({ action }) => {
      expect(action?.url).not.toContain("ufcfightpass.com");
      expect(action?.url).toMatch(/^https:\/\/(youtu\.be|(www\.)?youtube\.com|www\.ufc\.com)\//);
    });
  });

  it("does not assign the same signature-fight destination to multiple fighters", () => {
    const ownersByUrl = new Map<string, string[]>();
    Object.entries(profileSignatureFightUrls).forEach(([slug, url]) => {
      ownersByUrl.set(url, [...(ownersByUrl.get(url) ?? []), slug]);
    });
    const duplicates = [...ownersByUrl.entries()].filter(([, slugs]) => slugs.length > 1);
    expect(duplicates).toEqual([]);
  });

  it("locks Max Holloway's full-fight destination", () => {
    expect(resolveProfileWatchAction("max-holloway")).toMatchObject({
      label: "Watch Signature Fight",
      source: "signature",
      url: "https://youtu.be/AgoyvEWTRfA?is=3sqCysAYD4xos1j_",
    });
  });

  it("locks the corrected Matt Hughes destination separately from Shogun Rua", () => {
    const mattHughes = resolveProfileWatchAction("matt-hughes");
    const shogunRua = resolveProfileWatchAction("shogun-rua");

    expect(mattHughes).toMatchObject({
      label: "Watch Signature Fight",
      source: "signature",
      url: "https://youtu.be/W7StRPCtF-E?is=W9q0sloxVcyJN5XW",
    });
    expect(shogunRua?.url).toBe(
      "https://youtu.be/08YmP1EM2ms?is=gQIDS9i91zPsk3kX",
    );
    expect(mattHughes?.url).not.toBe(shogunRua?.url);
  });

  it("locks the audited BJ Penn and Cris Cyborg replacements", () => {
    expect(resolveProfileWatchAction("bj-penn")?.url).toBe(
      "https://www.youtube.com/watch?v=ENLeaM4XvKk",
    );
    expect(resolveProfileWatchAction("cris-cyborg")?.url).toBe(
      "https://www.youtube.com/watch?v=cQN5Jd6WBms",
    );
  });

  it("uses the locked V1 destinations for representative fighters", () => {
    expect(resolveProfileWatchAction("jon-jones")).toMatchObject({
      label: "Watch Signature Fight",
      source: "signature",
      url: "https://youtu.be/ILOnZDCbmKM?is=YBFWXqGDjc9mpcjR",
    });
    expect(resolveProfileWatchAction("georges-st-pierre")?.url).toBe(
      "https://youtu.be/4BCLM2kLh9I?is=F6TfTvsJpzKshLPK",
    );
    expect(resolveProfileWatchAction("alex-pantoja")?.url).toBe(
      "https://youtu.be/7sj-snC5qWk?is=_DkasmmAc4OA-IDR",
    );
    expect(resolveProfileWatchAction("amanda-nunes")?.url).toBe(
      "https://youtu.be/qwPBPiUzgag?is=pTBaihmA06TEDxKo",
    );
  });

  it("routes every UFC Ranking Spotlight Watch Moment to a direct YouTube video", () => {
    for (const fighter of allTime) {
      const action = resolveWatchMomentAction(fighter.slug);
      if (action) expect(isYouTubeVideoUrl(action.url), fighter.slug).toBe(true);
    }
  });

  it("keeps fighter profiles on the signature fight while Home spotlight uses the short", () => {
    const profileAction = resolveProfileWatchAction("cain-velasquez");
    const spotlightAction = resolveWatchMomentAction("cain-velasquez");

    expect(profileAction?.source).toBe("signature");
    expect(spotlightAction?.source).toBe("watch-moment");
    expect(spotlightAction?.url).toContain("youtube.com/shorts/");
    expect(spotlightAction?.url).not.toBe(profileAction?.url);
  });
});
