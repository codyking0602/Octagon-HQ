# UFC media reconciliation — PR 1

Audit baseline: `5b2583d8be07d712e460c5a8335e1a8d22682102`. No media bytes, database, rankings or live behavior changes.

## Locked owner contract

| Canonical filename | Purpose | Standard |
|---|---|---|
| <slug>-thumb.webp | Universal headshot for Home, Rankings, Picks, games, SKCS lists | Transparent face/shoulders, square, minimum 320×320, prefer 640×640 |
| <slug>.webp | Rankings HQ profile | Preserve owner's exact selected image bytes, appearance and crop. Naming/reference correction only. |
| <slug>-spotlight.webp | Fight previews and Rankings Reveals | Transparent waist-up cutout, existing target 626×800 or better, visual approval required |

Rankings must use pure black as UI background; preserve current Home appearance with UI background, not baked image matte. Re-source the verified original for transparent thumbnails; no AI-reconstructed faces, artificial upscaling of legacy low-res files, background contamination or substitution between roles. No second Home headshot library after verified migration. Preserve existing spotlights; acquire for current/future SKCS members, applicable fight previews and active ranked fighters when actually needed for reveal. No blanket retired-fighter requirement (GSP). Missing spotlight must be explicit; use typography rather than wrong-role image. Do not change behavior in this audit PR.

## Reproduce the audit

From current checkout with installed dependencies:
```sh
npx vitest run src/features/rankings/ufcMediaReconciliation.test.ts
UFC_MEDIA_AUDIT_OUTPUT=/tmp/ufc-media-reconciliation.json npx vitest run src/features/rankings/ufcMediaReconciliation.test.ts
```
Audit scans all local image headers for dimensions and alpha metadata, records Git-style hashes, groups duplicate files, enumerates current composed ranking inputs and SKCS, reports local missing spotlight files, and inventories static literal references and source mappings. JSON output is opt-in. It is not a visual-quality gate; an alpha flag or dimensions alone do not prove quality. Unknown formats remain explicitly unmeasured. The adjacent pinned snapshot captures baseline tree metadata and live remote records. It is evidence, not a second runtime ledger. Re-run from current main for each later batch.

## Baseline and consumer map

- 687 local images; 441 thumbnail files; 83 Home images; 59 spotlight files; 7 -profile names. Home source registry 83/85; blocked: diego-lopes, frank-shamrock. 194 live remote records, not assumed to be unique from local fighters or quality-approved.
- Prior header sampling verified 160×160 Bilal Hasan, Jon Jones, Alex Pereira, GSP, Charles Oliveira and others. Bilal's separate 460×700 spotlight had a visible background artifact; do not use it as-is.
- Rankings: rankingModel.ts resolves canonicalRankingInputs presentation.thumbUrl/photoUrl; FighterPhoto.tsx applies canvas processing and Lopes-specific cropping to thumbs; config/brand.ts already defines canonical thumb/profile names. Preserve exact profile blob hashes in later changes.
- Diego Lopes: rankings/data/diegoLopesRanking.ts binds profile to diego-lopes-spotlight.webp and no bare profile file exists. Resolve actual owner-selected provenance before renaming; a separate true spotlight may be required.
- Home: home/UfcHomeFighterPortrait.tsx prefers registry-listed .home.webp then thumb; generate-ufc-home-ranked-espn.py uses verified ESPN original, face crop, dark matte and 640×640 output. Reuse source IDs, not flattened files. Existing tests intentionally preserve old thumbnails and must be migrated later.
- Picks: picks/FighterThumbnail.tsx resolves aliases, static remote override, local files and runtime registry; explicit official-only event media must retain its no-fallback behavior. Runtime normalizer accepts ESPN full PNG URLs only, despite UFC records in database; inspect separately.
- Fight preview: picks/MainEventSpotlight.tsx resolves local spotlight, remote spotlight, profile then thumb. Last two violate new role contract; remove only when coverage and fallback are ready. Generic profile glob also admits other suffixes.
- Rankings Reveal: rankings/reveal/portraits.ts hardcodes four spotlight slugs, otherwise Home, thumb or SKCS photoUrl; later switch to explicit spotlight or typographic fallback, never size-based selection.
- SKCS: home/shanesWatchlist.ts has its own photoUrl, dated Yakhyaev variant and remote Alice Pereira image. Validate alias/identity before consolidation.
- Remaining dynamic consumers: search FighterThumbnail, fighterThumbnailPath, FighterPhoto, thumbUrl, profileUrl, /assets/fighters/, -spotlight and .home.webp across src, scripts, supabase. The scanner reports literal paths; runtime dynamic and historical event-specific usage still require call-site/browser verification.
- Existing tools to extend, not recreate: scripts/ufc_prep_asset_inventory.py, scripts/ufc_thumb_rejections.py, docs/ufc-media-retry-policy.md, scripts/verify-live-ufc-media-delivery.mjs, verified Home ESPN source registry.

## Handoff

1. PR 2 (ChatGPT): naming and role wiring reconciliation only; preserve exact owner-selected profile bytes. Record old/new path and matching blob hash; block ambiguous provenance rather than guessing.
2. PR 3 (Codex): pilot Jon Jones plus four representative fighters including SKCS and legacy thumbnail; original source verification and visual checks across Home, Rankings, Picks and games at mobile/desktop sizes.
3. PR 4 (Codex): consolidate 83 Home-source candidates; retain redundant files until consumers and appearance verified. Reuse source registry.
4. PR 5 (Codex): actual below-320 queue, batches of 25–40, SKCS then ranked, active then historical. Record source identity/URL, native dimensions, output dimensions/alpha, visual review and commit. Size-passing images still need visual screening.
5. PR 6 (Codex): required missing spotlight acquisition and suspect existing image review. No unnecessary retired-fighter acquisition.
6. PR 7 (ChatGPT): finish role-specific wiring, remove redundant Home files only after references and production verified; preserve explicit event exceptions.
7. PR 8 (ChatGPT): extend existing automation/CI and onboarding with technical and visual gates. Do not auto-approve from dimensions alone.

Resolve current main for each batch; inspect existing implementation; persist progress and rejections; exact PR head green before merge; verify production after behavior/media changes. Failed source is a blocker, not permission to use the wrong role.

## Limits

Baseline inventory is complete for tree image metadata and registry rows, not individual visual review. Executable scanner measures local image headers and actual composed ranking bindings in a checkout. Connector has no bulk clone or browser here. Remote decode, effective face quality, and dynamic usage verification remain open until reviewed; do not claim full visual completion.
