# Contributing to BuilderKit Skills

Thank you for helping maintain the open-source, security-gated directory of `SKILL.md` agent skills at **`1811LabsYT/skills`** ([builderkit.ai/skills](https://builderkit.ai/skills)).

BuilderKit is intentionally selective: **supply-chain safety, real instructional depth, and active maintenance come before catalog size.** Independent builders and official vendor teams compete on the exact same merit-first rubric.

---

## Inclusion Requirements

Every nominated skill must pass **all** of the following deterministic checks:

1. **Open `agentskills.io` Specification:** Clean YAML frontmatter (`name`, `description`) and structured Markdown instructions.
2. **Immutable Commit Pinning:** `source.pinned_sha` must be a full 40-character GitHub commit SHA (never `main` or a mutable tag).
3. **Active Maintenance (<180 Days):** Upstream repository must not be archived and must have been updated within the last 180 days.
4. **Stage 1 Security Hard Gate (11 Checks, Mandatory Pass):** Zero `critical` and zero `high` findings from `scripts/lib/security-scanner.ts`:
   - `SEC-001`: No hidden Unicode Tag-block, BiDi override, or zero-width prompt smuggling
   - `SEC-002`: No prompt-injection or stealth guardrail-override directives
   - `SEC-003`: No remote `curl`/`wget` piped into a shell (`sh`/`bash`/`zsh`/`iex`)
   - `SEC-004`: No credential harvesting or secret exfiltration commands
   - `SEC-005`: No reverse shells, fork bombs, or destructive root commands
   - `SEC-006`: No base64/obfuscated payload execution
   - `SEC-007`: No opaque URL shorteners or raw public IPv4 endpoints
   - `SEC-008`: No hardcoded live API keys or private key material
   - `SEC-009`: No bundled sensitive dotfiles (`.env`, `.npmrc`, etc.)
5. **Stage 2 Anti-Inflation Rubric v2.0 (100 Points):**
   - **>= 80 / 100**: **Gold Standard** (`S`: 94-100, `A+`: 87-93, `A`: 80-86)
   - **65 - 79 / 100**: **Verified** (`A`: 78-79, `B`: 65-77)
   - **< 65 / 100**: Automatically rejected by CI
6. **Zero Duplicates:** Both `slug` and `(source.repo, source.skill_file)` must be unique across `registry/skills/`.

---

## How to Nominate a Skill via Pull Request

### 1. Choose the Right Pillar & Subcategory
Check [`registry/pillars.yaml`](registry/pillars.yaml) for the 7 Worlds, 18 Universal Pillars, and 100 canonical subcategories.

### 2. Add One YAML Record
Create `registry/skills/<pillar>/<slug>.yaml`:

```yaml
slug: my-great-skill
name: My Great Skill
pillar: backend-data-ai
subcategory: databases-sql
lifecycle_stage: create
summary: Concise one-sentence summary of what the skill teaches an agent to do.
why_gold: Explain in 1-2 sentences why builders should trust and adopt this skill.
best_for: Specific persona and scenario where this skill beats peer options in the same subcategory.
tags:
  - postgres
  - migrations
agent_compatibility:
  - claude-code
  - cursor
  - codex
  - windsurf
  - antigravity
  - copilot
source:
  repo: owner/repo
  ref: main
  path: skills/my-great-skill
  skill_file: skills/my-great-skill/SKILL.md
  pinned_sha: 0123456789abcdef0123456789abcdef01234567
  license: MIT
  author: Maintainer Name
  author_type: verified-community
install:
  npx_skills: npx skills add owner/repo --skill my-great-skill
  manual_url: https://github.com/owner/repo/tree/0123456789abcdef0123456789abcdef01234567/skills/my-great-skill
```

### 3. Live-Vet, Rebuild Index & Verify Locally

```bash
npm install
npx tsx scripts/vet-registry.ts --slug my-great-skill --write
npm run verify
```

Commit the updated YAML file alongside the regenerated `dist/` artifacts and `CATALOG.md`, then open a Pull Request. CI will automatically run the Stage 1 Security Gate, Rubric v2.0 check, unit tests, and clean-diff verification.
