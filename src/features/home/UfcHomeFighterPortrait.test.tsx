import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { RankingFighter } from "../rankings/rankingModel";
import { UfcHomeFighterPortrait, UFC_HOME_PORTRAIT_PROOFS } from "./UfcHomeFighterPortrait";
import { UFC_HOME_PORTRAIT_SLUGS } from "./ufcHomePortraitSlugs";

function fighter(slug: string): RankingFighter {
  return {
    slug,
    displayName: slug.replaceAll("-", " "),
    thumbUrl: "/assets/fighters/" + slug + "-thumb.webp",
  } as RankingFighter;
}

describe("UFC Home-only ranked fighter sourced portraits", () => {
  it("uses the full verified Home-only portrait list (and keeps the three original approvals)", () => {
    expect([...UFC_HOME_PORTRAIT_PROOFS].sort()).toEqual([...UFC_HOME_PORTRAIT_SLUGS].sort());
    for (const slug of ["amanda-nunes", "ciryl-gane", "kayla-harrison"]) {
      expect(UFC_HOME_PORTRAIT_PROOFS.has(slug)).toBe(true);
    }
    expect(UFC_HOME_PORTRAIT_PROOFS.size).toBeGreaterThan(35);
  });

  it("rotates through all reviewed Home sources and both additional pilots", () => {
    const view = render(<UfcHomeFighterPortrait fighter={fighter("jon-jones")} />);
    for (const slug of [...UFC_HOME_PORTRAIT_SLUGS, "bilal-hasan", "diego-lopes"]) {
      view.rerender(<UfcHomeFighterPortrait fighter={fighter(slug)} />);
      expect(screen.getByRole("img"))
        .toHaveAttribute("src", "/assets/fighters/" + slug + "-thumb.webp");
    }
  });

  it("keeps unlisted fighters on the canonical thumbnails", () => {
    render(<UfcHomeFighterPortrait fighter={fighter("frank-shamrock")} />);
    expect(screen.getByRole("img"))
      .toHaveAttribute("src", "/assets/fighters/frank-shamrock-thumb.webp");
  });
});
