# UFC thumbnail restoration · PR 5

Base [46d94c3](https://github.com/codyking0602/Octagon-HQ/commit/46d94c3910b1dc9acb546ce7ce028389db220865). Awaiting Cody’s visual approval.

| Technical audit | Main | Proposed |
|---|---:|---:|
| Thumbnail files | 441 | 442 |
| Under 320 px | 252 | 4 |
| Opaque | 6 | 2 |
| Non-square | 0 | 0 |

255 replacements cover 248 undersized files and seven wider poses (Cody Durden, Farman Hasanov, Jacobe Smith, Luana Santos, Ode Osbourne, Tom Nolan and Yana Santos). Alice Pereira adds a local SKCS headshot from the existing ESPN URL. Of 186 unchanged files, 85 were already approved, two are legacy PNG duplicates for Joanna and Valentina, 95 passed review and four remain held. Counts include files with dated names.

## Sourcing requests

All four originals on disk are 160 px. See the [follow-up comparison](followup.jpg). Please supply verified transparent headshots at least 320 px square or links to originals.

- Frank Shamrock has a baked background and belt pose. PR 4 recorded an ESPN 404 and UFC placeholder. No new source surfaced.
- Tim Sylvia has a baked arena background and action pose. ESPN 2354048 returned no photo and UFC lists no headshot.
- Houston Alexander has transparency but insufficient detail. ESPN 2335529 returned no photo and UFC lists no headshot.
- Eduardo Henrique has a wider gloves-up pose. No unambiguous ESPN photo or UFC athlete page. The separately listed Eduardo Chapolin was not used as a substitute.

## Review evidence

[Home, Rankings and Picks](app.jpg) · [SKCS](skcs.jpg) · [Six game views](games.jpg)

Local Chromium component fixtures at 390 × 844 and 1440 × 960. Home and Rankings show approved controls. Picks, SKCS and games show restored assets. Sample matchups and rounds are layout fixtures. Rankings rows retained black backgrounds. No new rectangular backgrounds, clipped faces or page overflow observed. Event overrides and the dated Yakhyaev source stay in place.

## Batch ledger

Each pair shows the old file on black and the candidate on blue-gray. Alice had no local predecessor. Green indicates a new file, white an unchanged file and gold a sourcing hold at first review. **[Follow-up](followup.jpg) supersedes the gold entries** and resolves eight of twelve. JSON rows reflect final status. UFC pages confirmed the current names Josh Culibao, Katlyn Cerminara, Michelle Waterson-Gomez and Tecia Pennington.

| Batch | Final ledger | Restored or added | Retained | Held |
|---|---|---:|---:|---:|
| [01](01.jpg) | [JSON](01.json) | 21 | 3 | 1 |
| [02](02.jpg) | [JSON](02.json) | 25 | 0 | 0 |
| [03](03.jpg) | [JSON](03.json) | 24 | 0 | 1 |
| [04](04.jpg) | [JSON](04.json) | 25 | 0 | 0 |
| [05](05.jpg) | [JSON](05.json) | 25 | 0 | 0 |
| [06](06.jpg) | [JSON](06.json) | 25 | 0 | 0 |
| [07](07.jpg) | [JSON](07.json) | 25 | 0 | 0 |
| [08](08.jpg) | [JSON](08.json) | 24 | 0 | 1 |
| [09](09.jpg) | [JSON](09.json) | 25 | 0 | 0 |
| [10](10.jpg) | [JSON](10.json) | 24 | 0 | 1 |
| [11](11.jpg) | [JSON](11.json) | 6 | 19 | 0 |
| [12](12.jpg) | [JSON](12.json) | 3 | 22 | 0 |
| [13](13.jpg) | [JSON](13.json) | 1 | 24 | 0 |
| [14](14.jpg) | [JSON](14.json) | 2 | 23 | 0 |
| [15](15.jpg) | [JSON](15.json) | 1 | 4 | 0 |

## Validation and resumption

The queue starts with SKCS and Frank, followed by low-resolution active and historical assets, then the remaining local files. Skip completed rows. Revisit holds only with new sourcing evidence. Each source is a registry mapping, an ESPN MMA athlete match or an official UFC event headshot. For unchanged files, upstream metadata may be unknown. Nulls mean unavailable and registry links on retained rows are references only.

All 256 new files were checked against the source SHA-256 and native crop, including decoded premultiplied color and alpha equality. Crop coordinates are left, top, right and bottom. Negative top adds transparent clearance. Alpha lists minimum and maximum. Lossless output sizes were 436 px (233), 486 px (7) and 325 px (16). Yoel Romero’s shoulders reach the lower corners and passed manual review. Checked rejected blobs, publisher bands, side panels and duplicate output hashes. Only the 256 ledger thumbnail paths changed under public. All profiles, spotlights, legacy Home files and PR 3–4 thumbnails are byte-identical to the base.

Run the audit and verify the batch hashes from the repository root.

```sh
UFC_MEDIA_AUDIT_OUTPUT=/tmp/ufc-media.json node_modules/.bin/vitest run src/features/rankings/{ufcMediaReconciliation,ufcThumbnailRestoration}.test.ts
```
