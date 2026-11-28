// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlayLandingGameLibrary } from "./PlayLandingPresentation";

describe("Bar Trivia Casual access", () => {
  it("surfaces a public Casual Bar Trivia card on Football", () => {
    render(<PlayLandingGameLibrary sport="football" onNavigate={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Bar Trivia/i })).toBeInTheDocument();
    expect(screen.queryByText(/CASUAL · OWNER ONLY/i)).not.toBeInTheDocument();
  });

  it("surfaces a public Casual Bar Trivia card on UFC", () => {
    render(<PlayLandingGameLibrary sport="ufc" onNavigate={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Bar Trivia/i })).toBeInTheDocument();
    expect(screen.queryByText(/CASUAL · OWNER ONLY/i)).not.toBeInTheDocument();
  });
});
