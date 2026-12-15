# UFC media PR 3 · Universal thumbnail pilot

**Awaiting Cody’s visual approval.** Base `ce2c287b5e72ecccfbf59d4b41b679ec9f573b38`. Media and rendering commit `7f15149d53f59437916e53430ff1a4dd127df07b`. Check the PR’s final head for Validate V2 before any merge. Stop here until approved.

[Mobile and desktop captures](app.jpg) · [Six game views](games.jpg) · [Full comparison](comparison.png)

![Legacy thumbnails, retained Home portraits and the same new cutouts on black and checkerboard](comparison.png)

## Source and review ledger

All dimensions are pixels. The alpha column gives the decoded range and percentage of completely transparent pixels. The final column records visual inspection at native size, on contrasting backgrounds and in the UI. Owner review remains open for all five.

| Fighter | Verified original | Source | Lossless WebP | Alpha | Review |
| --- | --- | --- | --- | --- | --- |
| Jon Jones | [ESPN 2335639](https://a.espncdn.com/i/headshots/mma/players/full/2335639.png) | 600 × 436 | 436 × 436 | 0–255 · 52.5% | Beard and belt edges stay distinct. Same composition as Home. |
| Alex Pereira | [ESPN 4705658](https://a.espncdn.com/i/headshots/mma/players/full/4705658.png) | 600 × 436 | 436 × 436 | 0–255 · 54.5% | Clean hairline, both shoulders and tattoo detail. **Different photo** at the same verified URL. Compare the beard and skin tone against Home before approving. |
| Amanda Nunes | [ESPN 2516131](https://a.espncdn.com/i/headshots/mma/players/full/2516131.png) | 600 × 436 | 436 × 436 | 0–255 · 40.6% | Fine curls preserved against black and slate. Framing matches Home. |
| Bilal Hasan | [ESPN 5264405](https://a.espncdn.com/i/headshots/mma/players/full/5264405.png) | 600 × 436 | 436 × 436 | 0–255 · 57.5% | Flyaway hair intact. Face remains clear in the small SKCS row. No dedicated Home file. |
| Diego Lopes | [UFC original](https://ufc.com/images/2026-12/LOPES_DIEGO_12-12.png) on [his athlete page](https://www.ufc.com/athlete/diego-lopes) | 520 × 325 | 325 × 325 | 0–255 · 53.0% | Hair and ears clear. Shoulders reach the base without the old blank band or a second zoom. No dedicated Home file. |

The [Home registry](../../../src/features/home/ufcHomeEspnSources.json) supplies the first three IDs. The [PR 1 remote records](../ufc-media-baseline-2026-12-14.json) identify Hasan and Lopes. Reject [Lopes’s ESPN PNG](https://a.espncdn.com/i/headshots/mma/players/full/4881999.png) for this purpose at 350 × 254. The UFC original is the headshot linked from his page, separate from his full-body image. ESPN’s [alternate delivery of Pereira](https://a.espncdn.com/combiner/i?img=%2Fi%2Fheadshots%2Fmma%2Fplayers%2Ffull%2F4705658.png) also shows the newer pose.

## Reproduction and checks

Use the committed WebPs for review. To reproduce from matching PNG bytes, follow the [Home generator](../../../scripts/generate-ufc-home-ranked-espn.py) center framing before its matte and resize. Convert to RGBA, crop the boxes below with Pillow, then save as WebP with `lossless=True, quality=100, method=6`. Right and bottom are exclusive. Negative top coordinates add transparent headroom and shift the subject down without scaling. No sharpening, background removal, interpolation or generated pixels. Treat changed input hashes as new photos requiring review.

| Slug | Crop (left, top, right, bottom) | Original SHA-256 | Output Git blob |
| --- | --- | --- | --- |
| jon-jones | 82, 0, 518, 436 | `9dd55c70b179f98af8b6faf935d546d7c34c1c82c25e46518ee798213fd363e1` | `d6868898ab28207f6e476608532eea51e745fdcb` |
| alex-pereira | 82, 0, 518, 436 | `929a5dba9f744cfee5094ddbda241a9433a0ed93c3e72fabbc1549ddefccd27f` | `58a9b6fc698b2e41c97989e9176151baaf819ea9` |
| amanda-nunes | 82, 0, 518, 436 | `922e5b736d8aa852c0c9d72478571a6f326576c8549a9eba9127618edf033305` | `75bcb25b1b2203e6908c79457d4b15841d01a8b6` |
| bilal-hasan | 82, −18, 518, 418 | `b83f8056dcd8f2ae6f1ba56c65b3df0c8c063cf87afcf5f1c3f2321959d67762` | `d5c45e1bb4cb49c82f90a25a500f712d0812ec0b` |
| diego-lopes | 97, −17, 422, 308 | `ee5f780c3091dc5a58e6a97a1c7be0c4e4ec03a61706386190f1198e4d1128b7` | `15f45e8f544eca3abefffaa746feb19b25cf9423` |

- All originals passed `require_clean_original_thumb`. The decoded outputs matched the original crop at every visible pixel and passed the publisher strip, side panel and rejected-blob checks in [asset_ingest.py](../../../scripts/asset_ingest.py). No publisher remnants seen. The legacy padded-tile validator expects three transparent corners and flags shoulder-to-edge crops as rectangles. Inspected both lower corners directly. They contain shoulders, clothing or belt. No generic ingestion rules were changed.
- In local Chromium at 390 × 844 and 1440 × 960, checked image dimensions, computed backgrounds, horizontal fit and rendered edges. Used app components with local event and game fixtures. No production picks or scores were written.
- Rankings search and the Home rotation cover Jones, Pereira, Nunes and Lopes. Rankings computes to black and Home to `#111820`. Hasan belongs to SKCS at #7. His Home portrait was also exercised in isolation without adding him to Rankings. All 80 other registered Home portraits retain their original path.
- Picks showed all five. Official-only and unavailable-image cases retain their behavior. Higher or Lower, Find the Leader, Blind Rank, Keep 4 / Cut 4, Blind Resume recap and Hit the Number showed transparent backgrounds on the pilot images. Black tiles on other fighters are unchanged.
- Only the five canonical `-thumb.webp` assets changed under `public/`. Profile, spotlight, retained Home files, ranking inputs and event overrides are unchanged. For follow-up, use the PR checks and these captures. No deployment or further migration is authorized by this pilot.
