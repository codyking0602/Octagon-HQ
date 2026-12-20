# CROWNS screen previews

The source of a display derivative is the existing private WebP, never a print sheet. The only extra representation is the browser's rendered image. Do not upload another copy. The private storage policy authorizes the existing v1 keys for eligible members. The storage and signing path does not change.

1. Upload original art through Studio. The existing encoder makes thumb and viewer previews. Keep the current 75,000 and 300,000 byte ceilings and the current dimensions.
2. The catalog maps the card's series to its family. Variants inherit that family. CrownsDisplay indexes each permitted source path and CrownsPreview applies a local sRGB transfer curve to its signed WebP. This also covers newly released cards. No extra URL, session, permission or metadata is used.
3. To add a display surface, use CrownsPreview with its existing sourcePath inside CrownsDisplay. Preserve the image props. Keep raw file pickers and CrownsOriginalArtwork outside this treatment. The Share / QR action, original download and print flow must remain unfiltered.
4. The 17 controls in displayLift use additive byte levels at equal input intervals from 0 to 255 for each RGB channel. Interpolate linearly. Pin black and white, keep each transfer strictly increasing and preserve alpha. Avoid extra processing on the original. This approach uses no resampling, crop, re-encoding or sharpening.

| Front treatment | Peak lift | Midpoint lift |
| --- | ---: | ---: |
| Eclipse family | 19 | 16 |
| Immortalized | 15 | 13 |
| Immortalized Gold | 18 | 15 |
| Nova family except Focus | 8 | 7 |
| Best in the World | 4 | 3 |
| Classic Base, Showcase, Focus, independent and unknown | 0 | 0 |

Backs stay neutral except Crown Jewel. Its 5, 12 and 14 level lifts near input 16, 32 and 48 separate dark diamond facets. The midpoint lift is 8 and the top highlights remain fixed. Do not apply this as a global back rule.

Before adjusting presets, run the CROWNS test suite with the normal validation workflow. Inspect the checklist, collection examples, Vault and Spotlight at phone and desktop sizes. Compare shadow detail, white lettering, skin tones, gold edges and QR scans. Confirm denied requests and missing previews retain the existing unavailable state. Check that Share / QR uses the original and no extra storage requests were introduced. Roll back by reverting this UI change, leaving v1 delivery enabled.
