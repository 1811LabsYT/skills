## Summary
Describe the skill(s) added, updated, or pruned in this PR.

## Verification Checklist
- [ ] Skill YAML lives at `registry/skills/<pillar>/<slug>.yaml` with a valid pillar and subcategory from `registry/pillars.yaml`
- [ ] `source.pinned_sha` is an immutable 40-character GitHub commit SHA (never `main` or a tag)
- [ ] Upstream repository is not archived and was updated within the last 180 days
- [ ] Ran `npx tsx scripts/vet-registry.ts --slug <slug> --write` (Stage 1 Security Gate passed, 100-point rubric score >= 65)
- [ ] Ran `npm run verify` (`tsc --noEmit`, `npm run test:scripts`, `npm run vet:offline`, and `npm run build:index`)
- [ ] Committed updated `dist/` artifacts and `CATALOG.md`
