import { expect, it } from "vitest";
import { announcedUfcFights, parseUfcEventPage } from "../../../supabase/functions/sync-next-ufc-event/ufcEventParser";

const page = `<div class="c-hero__headline-prefix">UFC 336</div>
<div class="c-hero__headline-suffix" data-timestamp="1801360800">Jan 30</div>
<h2>Fight Card</h2>
<div class="c-listing-fight"><a href="/athlete/joshua-van">Joshua Van</a>
<a href="/athlete/manel-kape">Manel Kape</a></div>`;
const url = "https://www.ufc.com/event/ufc-336";
it("retains announcements across the year boundary without assigning a section or opening Picks", () => {
  const result = announcedUfcFights(page, url);
  expect(result.startsAt).toBe("2027-01-31T02:00:00.000Z");
  expect(result.announced).toMatchObject([{ section: null, red_fighter_source_id: "joshua-van" }]);
  expect(() => parseUfcEventPage(page, url)).toThrow(/sectioned/);
  expect(() => announcedUfcFights(page, url.replace("336","335"))).toThrow(/mismatch/);
  expect(() => announcedUfcFights(page.replace("1801360800",""), url)).toThrow(/timestamp/);
});
