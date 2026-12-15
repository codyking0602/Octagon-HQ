# UFC media PR 8 — permanent safeguards

Baseline: f2ae60845fb89323e97e3ce490167e3abddb2247. No media bytes are changed.

- The existing Asset Ingest pipeline now rejects new undersized sources, requires matching ESPN athlete ID and reviewed identity even for square direct MMA headshots, chooses native square output dimensions up to 640px, and caps fit scale at 1.0 for both roles. It does not permit a generic headshot as a dedicated spotlight. Existing handpicked profiles cannot be overwritten through ingest.
- Inventory reads PR 7's shared spotlight aliases and reports local spotlight gaps separately, so the daily selected-card workflow can acquire only genuinely required missing pairs.
- Existing Validate V2 core runs the inventory and new-file gate tests. The byte baseline records 533 pre-existing role assets solely for grandfathering exact previously shipped bytes, including old PNG duplicates, narrower spotlights and four undersized thumbnail source holds. New/changed assets must be valid lossless transparent role-specific WebP; retired Home filenames are forbidden. Existing rejected blobs remain pending and cannot be added under a different name or altered to qualify merely through metadata.
- Existing SKCS coverage test additionally requires a local identity-bound headshot path (including the approved dated Yakhyaev asset), independently of the dedicated spotlight.
- The existing UFC Picks Prep instructions and source retry policy are updated; no extra scheduler or publication workflow. Existing visual review, exact-head CI and live-byte checks still apply.
- Additional inherited visual exception discovered in the exact main tree: Akbar Abdullaev's current thumbnail matches rejected Git blob d0b8ce5cb683f1f69553a80c0fc6eb83e62c4de2. The pre-existing inventory already rejects it; keep its existing bytes but do not certify it as approved for new prep. This is distinct from the four undersized holds.

Limit: structural validation cannot establish correct identity, native source quality of a hand-supplied file or a clean rendered background by itself. The existing explicit source and rendered visual review remain required.
