import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { CrownsAdminMenu } from "./CrownsAdminMenu";

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="Destination">{location.pathname}{location.search}</output>;
}

function mount(owner = true) {
  const result = render(<MemoryRouter initialEntries={["/crowns/my-cards"]}>
    <CrownsAdminMenu owner={owner}/>
    <button type="button">Outside</button>
    <LocationProbe/>
  </MemoryRouter>);
  return result;
}

afterEach(cleanup);
describe("Crowns admin navigation", () => {
  it.each([
    ["Studio", "/crowns/studio?view=dashboard"],
    ["Manage ownership", "/crowns/my-cards?view=ownership"],
    ["Request Inbox", "/crowns/my-cards?view=requests"],
  ])("opens %s even if Safari blurs before the click", (label, destination) => {
    const { container } = mount();
    const details = container.querySelector("details")!;
    const summary = screen.getByText("Admin");
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    const link = screen.getByRole("link", { name: label });
    fireEvent.pointerDown(link, { pointerType: "touch" });
    fireEvent.blur(summary, { relatedTarget: null });
    expect(details.open).toBe(true);
    fireEvent.click(link);
    expect(screen.getByLabelText("Destination")).toHaveTextContent(destination);
    expect(container.querySelector("details")?.open).toBe(false);
  });
  it("closes on outside presses and Escape", () => {
    const { container } = mount();
    const summary = screen.getByText("Admin");
    fireEvent.click(summary);
    fireEvent.pointerDown(screen.getByText("Outside"), { pointerType: "touch" });
    expect(container.querySelector("details")?.open).toBe(false);
    fireEvent.click(summary);
    fireEvent.keyDown(summary, { key: "Escape" });
    expect(container.querySelector("details")?.open).toBe(false);
  });
  it("is not rendered for collectors", () => {
    mount(false);
    expect(screen.queryByText("Admin")).toBeNull();
    expect(screen.queryByText("Manage ownership")).toBeNull();
  });
});
