# UFC media reconciliation PR 2 — ranked profile naming

Baseline: 6782b2c8f1730a662587b958581f388bb1746b74

All three canonical Rankings HQ profile naming exceptions are corrected without changing any selected photograph or framing. The moves use existing Git blobs directly (no decode, resize, re-encode, or new image bytes).

| Fighter | Former file | Canonical file | Preserved Git blob SHA |
|---|---|---|---|
| rafael-dos-anjos | `rafael-dos-anjos-profile.webp` | `rafael-dos-anjos.webp` | `bf69fcf5d2ddec3a6698c6058a3e1dd3b566710e` |
| natalia-silva | `natalia-silva-profile.webp` | `natalia-silva.webp` | `4dc6c27cd4f6d853cdd3c5257695d17539b67215` |
| diego-lopes | `diego-lopes-spotlight.webp` | `diego-lopes.webp` | `196e5f498b81a203046a97e71458ddcdb362e4dd` |

Diego Lopes: owner upload 762068791f05c3fdd5ef527b705fe268b8b44c41 overwrote the true December 3 cutout from 4cc44090f4b9d63bff227407959ca0861a96a498. Visual inspection confirmed the latest is the owner's landscape belt celebration photo; earlier cutout blob 3b1e9ff4700cc9d97e59261a50d3d12e0ec48a08 contains visible colored publisher/background bands and is NOT restored. Original source manifest recorded the UFC athlete page and verified source https://ufc.com/images/styles/athlete_bio_full_body/s3/2026-06/LOPES_DIEGO_L_06-14.png?itok=UQIuHbZC. Codex PR 6 must acquire/visually verify a clean waist-up cutout. Until then, his fight-preview photo uses explicit initials rather than either wrong-role asset. A future dedicated spotlight takes precedence automatically. Rankings Reveal and all other legacy fallbacks remain deferred to PR 7. His selected profile crop and thumbnail are unchanged.

Other legacy -profile files are outside the three actual Rankings HQ exceptions. Existing same-name bare assets or non-ranked fighters can have distinct purposes: do not delete or overwrite them based on suffix alone. Resolve their usage in later spotlight/consumer reconciliation.

No ranking calculations, thumbnails, Home files, approved spotlights or database records changed. Historical PR 1 snapshot is immutable evidence of the pre-migration state.
