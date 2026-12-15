import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FighterPhoto } from "./FighterPhoto";

describe("FighterPhoto", () => {
  it("keeps native alpha for reviewed thumbnails and still processes legacy thumbnails", () => {
    const view = render(<FighterPhoto name="Diego Lopes" src="/assets/fighters/diego-lopes-thumb.webp" />);
    expect(view.container.querySelector("img")).toHaveClass("fighter-photo--universal");
    expect(view.container.querySelector("canvas")).toBeNull();
    view.rerender(<FighterPhoto name="Frank Shamrock" src="/assets/fighters/frank-shamrock-thumb.webp" />);
    expect(view.container.querySelector("canvas")).not.toBeNull();
    view.rerender(<FighterPhoto name="Diego Lopes" src="/assets/fighters/diego-lopes.webp" />);
    expect(view.container.querySelector("img")).not.toHaveClass("fighter-photo--universal");
  });

  it("renders initials instead of an empty image request when no URL is available", () => {
    const { container } = render(<FighterPhoto name="Jon Jones" src="" />);

    expect(screen.getByText("JJ")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
  });
});
