# UFC media PR 7 — final role-specific wiring and Home retirement

Baseline: d8f0dfe0665f4a3083d625cd0560233b42a7a0cc (PR 6 merged).

- UFC Home always uses the canonical ranking thumbnail via the existing FighterPhoto renderer. No separate Home bitmap or fallback path.
- The 83 formerly flattened Home assets are removed only after confirming a canonical replacement exists for every slug, with the exact before and replacement Git blobs recorded in [the removal receipt](ufc-media-pr7-removal.json). No retained asset is edited.
- The same local spotlight resolver now serves fight previews and Rankings Reveals, including both accepted spellings of Pantoja, Garry and Yakhyaev. Existing reviewed spotlight files take precedence.
- Existing official full-body remote sources for Joshua Van, Arman Tsarukyan and Mauricio Ruffy remain available to fight previews only. Former preview fallbacks to profile photos, ESPN headshots and nonverified third-party images are removed. Uncovered historical previews use the existing initials treatment rather than a wrong-role photo. Rankings Reveal uses dedicated local spotlights only; no unnecessary acquisitions for retired fighters. Failed decoding retains the existing typographic treatment. No changes to broadcast publication, animation, member view tracking or replay behavior.
- The verified ESPN Home registry, historical generators and previous audit ledgers are retained as provenance; both obsolete generator entrypoints now refuse execution. Existing live Home verification checks the canonical headshots. Production delivery verification adds a representative set of new SKCS and pilot assets.
- No profile, thumbnail or spotlight bytes, event-specific thumbnail overrides, ranking calculations, or unrelated styles changed.
- PR 8 still owns onboarding and automated ingestion quality enforcement. PR 5's four source holds remain unresolved and protected; no new sourcing attempted here.

Tests exercise all registered Home thumbnails, all current SKCS spotlights, identity aliases, missing-role and failed-decode behavior, and existing preserved hash checks. No new visual fixture claimed: the prior approved PR 4–6 renderings are the baseline.
