# UFC Home consolidation · PR 4

Base `cfc134c38731fce3ef413172d05ba0ab81710697` includes the five approved pilots. **80 of 80 remaining registered fighters migrated**, bringing coverage to 83 of 83. Cody’s visual approval is pending.

[Ledger with source and output hashes](ledger.json) · [Home, Rankings and Picks](app.jpg) · [Six game views](games.jpg)

## Four changed ESPN photographs

The columns show the old thumbnail, retained Home portrait and proposed transparent thumbnail. Review Sterling’s beard, Moreno’s pose, Oliveira without the belt and Adesanya’s lighting. The registry IDs are unchanged.

![Changed ESPN originals](changed.jpg)

## Review checkpoints

| Acquisition batch | Reviewed rows | Comparison | Checkpoint |
| --- | --- | --- | --- |
| 1 | 1–20 | [Pantoja through Henderson](sheet-1.jpg) | f992ed8 |
| 1 | 21–40 | [Cormier through Aldo](sheet-2.jpg) | ee7423f |
| 2 | 41–60 | [Van through Jackson](sheet-3.jpg) | 1542bba |
| 2 | 61–80 | [Dos Anjos through Zhang](sheet-4.jpg) | df7ce66 |

The ledger records the 600 × 436 PNG fetched from each registered URL. For 76 replacements the PR 3 crop uses native pixels with a 436 × 436 square and no resampling. Crop coordinates are left, top, right and bottom with exclusive end coordinates. Negative top adds transparent headroom. Pillow encoded lossless WebP at quality 100 and method 6. Decoded premultiplied pixels matched the crops. No flattened portrait was used as an input.

**Retained** means the existing 320 × 320 transparent lossless thumbnail was suitable and remains byte-identical. The ESPN hashes for Volkanovski, Dvalishvili, Natalia Silva and Yan identify the comparison sources only. Their existing images take priority, including different poses from the Home files.

All 80 sets were visually reviewed. Source changes were identified by comparing the original center crop on the Home matte with the existing portrait and checking the photos side by side. Bisping and Royce Gracie filled both bottom corners with shoulders. Gracie’s left arm also triggered the panel heuristic. Direct inspection confirmed skin in those regions. No pixels were painted or removed and no shared validation rule changed.

**Separate exception — Frank Shamrock.** Outside the 83. [ESPN MMA 2431343](https://www.espn.com/mma/fighter/_/id/2431343/frank-shamrock) lists no headshot and the [PNG endpoint](https://a.espncdn.com/i/headshots/mma/players/full/2431343.png) returned HTTP 404. [UFC](https://www.ufc.com/athlete/frank-shamrock) serves a placeholder. Keep the existing 160 × 160 fallback until a verified original becomes available.

## Verification

Local Chromium component fixtures at 390 × 844 and 1440 × 960 exercised all 80 Home portraits plus representative Rankings searches, Picks matchups, Higher or Lower, Find the Leader, Blind Rank, Keep 4 / Cut 4, Blind Resume and Hit the Number. Checked loaded dimensions, viewport fit, black Rankings and dark Home styling, and transparent game and Picks images. Joshua Van now uses the local thumbnail for normal Picks. Explicit event overrides still take precedence.

Compared the public tree to the base commit. Only 76 reviewed thumbnail paths changed. All profiles, spotlights, legacy Home portraits and pilots are byte-identical. Resume from the final PR checks and these review sheets. No further acquisition, deletion or release in this PR.
