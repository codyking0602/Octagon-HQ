import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { RevealPublisher } from "./RevealPublisher";

const { identity } = vi.hoisted(() => ({ identity: { owner: true } }));
vi.mock("../../identity/IdentityProvider", () => ({
  useIdentity: () => ({ profile: { id: "test", canControlPicks: identity.owner } }),
}));
vi.mock("./repository", () => ({ useRevealDraft: () => ({ data: null, isPending: false, isError: false }) }));
function renderPublisher() {
  return render(<QueryClientProvider client={new QueryClient()}>
    <RevealPublisher><a href="/?rankings-reveal=example">Replay</a></RevealPublisher>
  </QueryClientProvider>);
}
it("keeps owner controls collapsed next to the independent replay link", () => {
  identity.owner = true;
  renderPublisher();
  const gear = screen.getByRole("button", { name: "Rankings Reveal admin" });
  expect(gear).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("region", { name: "Rankings Reveal admin panel" })).toBeNull();
  expect(screen.getByRole("link", { name: "Replay" })).toHaveAttribute("href", "/?rankings-reveal=example");
  fireEvent.click(gear);
  expect(gear).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("region", { name: "Rankings Reveal admin panel" })).toBeVisible();
  expect(screen.getByText("No unpublished ranking movements.")).toBeVisible();
  fireEvent.click(gear);
  expect(screen.queryByRole("region", { name: "Rankings Reveal admin panel" })).toBeNull();
});
it("never shows admin controls to regular members", () => {
  identity.owner = false;
  renderPublisher();
  expect(screen.queryByRole("button", { name: "Rankings Reveal admin" })).toBeNull();
  expect(screen.getByRole("link", { name: "Replay" })).toBeVisible();
});
