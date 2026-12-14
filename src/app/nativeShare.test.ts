import { describe, expect, it, vi } from "vitest";
import { shareAppLink, shareArtworkFiles, shareCanonicalDestination } from "./nativeShare";

const fighterDestination = { kind: "fighter", fighterSlug: "jon-jones" } as const;
const runtimeToken = "fresh123";

describe("shareCanonicalDestination", () => {
  it("opens the platform share sheet with the exact destination and a fresh preview token", async () => {
    const share = vi.fn().mockResolvedValue(undefined);

    await expect(shareCanonicalDestination({
      destination: fighterDestination,
      title: "Jon Jones · Octagon HQ",
      text: "View Jon Jones in Octagon HQ.",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev/other/path",
      shareToken: runtimeToken,
      navigator: { share },
    })).resolves.toBe("shared");

    expect(share).toHaveBeenCalledWith({
      title: "Jon Jones · Octagon HQ",
      text: "View Jon Jones in Octagon HQ.",
      url: "https://octagon.hq-app.workers.dev/fighters/jon-jones?share=fresh123",
    });
  });

  it("copies only the exact destination URL with the fresh preview token", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    await expect(shareCanonicalDestination({
      destination: { kind: "picks-recap", eventId: "ufc-325" },
      title: "UFC 325 recap",
      text: "Recap copy that should not replace the link.",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: { clipboard: { writeText } },
    })).resolves.toBe("copied");

    expect(writeText).toHaveBeenCalledWith(
      "https://octagon.hq-app.workers.dev/picks?event=ufc-325&view=recap&share=fresh123",
    );
  });

  it("shares the exact completed Auction destination without embedding private state", async () => {
    const share = vi.fn().mockResolvedValue(undefined);

    await expect(shareCanonicalDestination({
      destination: {
        kind: "auction",
        auctionId: "123e4567-e89b-42d3-a456-426614174000",
      },
      title: "Octagon HQ Auction Result",
      text: "CODY 91.5 – SHANE 88. CODY wins.",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: { share },
    })).resolves.toBe("shared");

    expect(share).toHaveBeenCalledWith({
      title: "Octagon HQ Auction Result",
      text: "CODY 91.5 – SHANE 88. CODY wins.",
      url: "https://octagon.hq-app.workers.dev/play/auction?auction=123e4567-e89b-42d3-a456-426614174000&share=fresh123",
    });
    expect(JSON.stringify(share.mock.calls)).not.toMatch(/bid|rarity|formula|grade|deck/i);
  });

  it("does not copy after the member cancels the native share sheet", async () => {
    const cancelled = new Error("Share cancelled");
    cancelled.name = "AbortError";
    const writeText = vi.fn().mockResolvedValue(undefined);

    await expect(shareCanonicalDestination({
      destination: fighterDestination,
      title: "Jon Jones · Octagon HQ",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: {
        share: vi.fn().mockRejectedValue(cancelled),
        clipboard: { writeText },
      },
    })).resolves.toBe("cancelled");

    expect(writeText).not.toHaveBeenCalled();
  });

  it("falls back to Copy Link when the native share sheet fails", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    await expect(shareCanonicalDestination({
      destination: {
        kind: "comparison",
        leftFighterSlug: "georges-st-pierre",
        rightFighterSlug: "anderson-silva",
      },
      title: "GSP vs. Anderson Silva",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: {
        share: vi.fn().mockRejectedValue(new Error("Share failed")),
        clipboard: { writeText },
      },
    })).resolves.toBe("copied");

    expect(writeText).toHaveBeenCalledWith(
      "https://octagon.hq-app.workers.dev/rankings?compareLeft=georges-st-pierre&compareRight=anderson-silva&share=fresh123",
    );
  });

  it("reports unavailable when neither sharing nor clipboard is available", async () => {
    await expect(shareCanonicalDestination({
      destination: fighterDestination,
      title: "Jon Jones · Octagon HQ",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: {},
    })).resolves.toBe("unavailable");
  });
});

describe("shareAppLink", () => {
  it("shares an existing same-origin reproducible challenge URL", async () => {
    const share = vi.fn().mockResolvedValue(undefined);

    await expect(shareAppLink({
      url: "/play/wavelength?challenge=target-72",
      title: "Wavelength Challenge",
      text: "Can you beat my score?",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev/play",
      shareToken: runtimeToken,
      navigator: { share },
    })).resolves.toBe("shared");

    expect(share).toHaveBeenCalledWith({
      title: "Wavelength Challenge",
      text: "Can you beat my score?",
      url: "https://octagon.hq-app.workers.dev/play/wavelength?challenge=target-72&share=fresh123",
    });
  });

  it("rejects cross-origin links", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);

    await expect(shareAppLink({
      url: "https://example.com/not-octagon-hq",
      title: "Wrong app",
    }, {
      appOrigin: "https://octagon.hq-app.workers.dev",
      shareToken: runtimeToken,
      navigator: { share, clipboard: { writeText } },
    })).resolves.toBe("unavailable");

    expect(share).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe("shareArtworkFiles", () => {
  it("shares actual original files with no signed URL or private metadata", async () => {
    const file = new File(["original bytes"], "Card - back.png", {type:"image/png"});
    const share=vi.fn().mockResolvedValue(undefined),canShare=vi.fn().mockReturnValue(true);
    await expect(shareArtworkFiles([file],{navigator:{share,canShare}})).resolves.toBe("shared");
    expect(canShare).toHaveBeenCalledWith({files:[file]});
    expect(share).toHaveBeenCalledWith({files:[file]});
  });
  it("does not silently share an app link when files are unsupported",async()=>{
    const file=new File(["image"],"card.png",{type:"image/png"});
    const share=vi.fn(),writeText=vi.fn();
    await expect(shareArtworkFiles([file],{navigator:{share,canShare:()=>false,clipboard:{writeText}}})).resolves.toBe("unavailable");
    expect(share).not.toHaveBeenCalled();expect(writeText).not.toHaveBeenCalled();
    const error=new Error("Cancelled");error.name="AbortError";
    await expect(shareArtworkFiles([file],{navigator:{share:vi.fn().mockRejectedValue(error),canShare:()=>true}})).resolves.toBe("cancelled");
  });
});
