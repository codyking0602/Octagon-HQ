# UFC spotlight restoration · PR 6

Review against [9a1b01e](https://github.com/codyking0602/Octagon-HQ/commit/9a1b01e90ba0b55e6c4962743050d2ee4cc03612). **91 dedicated spotlights** comprise 49 retained files, nine repairs and 33 additions. All 11 current SKCS members have a local cutout. No outstanding source requests for the selected roster.

## Visual review

| Sheet | Scope | Ledger |
|---|---|---|
| [Before](existing.jpg) | All 58 original files, indexed with dimensions | [49 retained](retained.json) |
| [Priority](priority.jpg) | Seven SKCS additions, Diego Lopes and the Bilal Hasan repair | [Originals and hashes](priority.json) |
| [Repairs](repairs.jpg) | Eight other replacements | [Before and after](repairs.json) |
| [Ranked](ranked.jpg) | 25 additional active fighters | [Originals and hashes](ranked.json) |

Each comparison puts the base file on the left and the proposed asset on the right. A dash means there was no local spotlight. Diego’s celebration photo remains his profile. The rejected historical cutout was never reused.

[Fight preview](preview.jpg) · [Rankings Reveal](reveal.jpg) · Chromium 390 × 844 and 1440 × 960. The fight dialog uses MainEventSpotlight with a fictional matchup and sample statistics. The isolated Reveal fixture uses the existing Fighter markup and styles with Bilal's cutout supplied directly. Both layouts showed clear faces and transparent edges. The production Reveal resolver remains unchanged.

## Findings and decisions

All 58 originals had transparent pixels. Visual checks against contrasting backgrounds found issues that alpha alone missed.

- Replaced Bilal Hasan’s contaminated cutout, Ilimbek Akylbek’s cage fragments, the referee and arena behind Mehemmedeli Osmanli, and faint residue around Valesca Machado.
- Replaced Melissa Amaya’s missing hand, Salahdine Parnasse’s clipped shoulder, Rinya Nakamura’s distant pose and the cropped crowns of Wang Cong and Natalia Silva.
- No clear identity mismatch or additional publisher strip surfaced. The UFC page for Mehemmedeli Osmanli redirects to Mahammadali Osmanli. Valesca Machado’s canonical UFC URL displays Tina Black. Both were checked against the original local photography.
- 46 of the 58 originals met or exceeded 626 × 800. Ten narrower retained cutouts still look suitable at display size. Eight are 800 px tall. Song Yadong and Umar Nurmagomedov are 460 × 700. See the retained ledger for individual sizes and base file URLs. Original photographer files for retained media were not reacquired.
- The [85 ranked entries](coverage.json) include 14 existing spotlights and 26 additions including Diego. UFC athlete status guided acquisition. Dustin Poirier’s Active label conflicts with his documented UFC 318 retirement, so he was excluded. Five historical records lacked a readable status (Anderson Silva, Junior dos Santos, Quinton Jackson, Shogun Rua and Chael Sonnen). No active preview need was identified for them. The other 39 uncovered entries were retired or marked Not Fighting. No retired-only acquisition was requested.

## Reproduction and validation

The UFC profile parser in scripts/asset_ingest.py matched athlete names and full-body image references. Each ledger links both the styled reference and its unstyled original. All 42 originals had usable alpha. Trim transparent margins, retain the upper 53% of the visible body when taller than twice its width, and fit down with Lanczos inside 594 × 772 on a bottom-centered 626 × 800 transparent canvas. Encode lossless WebP. No background reconstruction, sharpening or enlargement. SHA-256 hashes cover downloaded and final bytes. Skip reviewed rows on resumption.

All 91 outputs had distinct hashes and alpha extrema 0–255. All 42 changed files passed the publisher band and upper side panel checks. The opt-in ufcMediaReconciliation audit found no missing SKCS cutouts. All 630 non-spotlight fighter images matched the baseline by Git blob. The complete public diff contained only the 42 ledger paths. No production code changed.
