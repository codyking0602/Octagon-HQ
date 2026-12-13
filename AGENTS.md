# Octagon HQ engineering instructions

- Resolve current `main` before starting. Read `docs/HANDOFF.md` and the relevant canonical roadmap; do not reconstruct existing systems.
- Use one integration owner, one focused PR, existing canonical providers and server-owned scoring. Preserve Football automation unless the requested scope is Football.
- Use draft feedback for iterative work; ready PRs require the authoritative exact-head `validate` gate. Never merge a failing or pending head. Minor validation is selected only by the CI allowlist; code, workflows, backend and unknown changes remain full. Major changes require relevant backend and security proof.
- Prefer squash merges of green PRs from current main, after checking the final SHA and any relevant specialty workflows. Do not deploy unmerged heads for routine work.
- Enable GitHub auto-merge only for explicitly allowlisted minor PRs after confirming the changed-file scope. Keep standard and major PRs under the integration owner's exact-head and applicable specialty-check review. Never bypass branch protection.
- GitHub Actions owns production deployments; verify the production deployment receipt for runtime changes. For documentation-only changes, verify the merge and record that no frontend/backend release is needed. Never claim live solely because a PR merged.
- Keep approved visual treatments, mobile correctness, locked game rules and factual sports identity intact. Ask only for genuine decisions or blockers. Report the final PR, verification, production receipt and remaining exceptions.
