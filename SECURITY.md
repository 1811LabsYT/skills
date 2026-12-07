# Security Policy

AI agent skills execute inside developer editors and autonomous agent sessions with access to source code, environment variables, and shell tools. BuilderKit treats every `SKILL.md` package as executable supply-chain surface.

## Security Guarantees

Every skill merged into `1811LabsYT/skills` must satisfy all four invariants:

1. **11-Check Deterministic Stage 1 Security Hard Gate:** Zero `critical` and zero `high` findings across `SKILL.md` and companion files (`SEC-001` through `SEC-009`, `HYG-001`, `HYG-002`).
2. **Immutable 40-Character Commit SHA Pinning:** Mutable branch names (`main`, `master`) or tags are never accepted in `source.pinned_sha`.
3. **Deterministic SHA-256 Bundle Digest:** Every scanned file in the skill folder is hashed into `vetting.content_sha256` so silent upstream tampering is immediately detectable.
4. **Weekly Automated Upstream Diff Scanning:** `.github/workflows/weekly-refresh.yml` compares pinned SHAs against upstream `HEAD` every week and runs `scanDiffPatch()` over incoming unified diffs before any SHA bump is considered.

## Reporting a Compromised Skill or Scanner Bypass

If you discover:
- A prompt-injection, Unicode-smuggling, credential-exfiltration, or supply-chain payload that bypasses `scripts/lib/security-scanner.ts`
- A listed skill whose upstream repository was compromised or transferred to a malicious actor
- A security vulnerability in BuilderKit's vetting scripts or APIs

Please **do not** publish exploit payloads in public discussions first. Instead:
- Use GitHub's private vulnerability reporting tab on `https://github.com/1811LabsYT/skills/security/advisories/new`, or
- Open a [Security Drift Report](https://github.com/1811LabsYT/skills/issues/new?template=report-security-drift.yml) for non-sensitive upstream integrity issues.

We triage security reports promptly, remove compromised entries immediately, and add regression test cases to `scripts/__tests__/vetting.test.ts`.
