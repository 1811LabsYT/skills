<div align="center">
  <a href="https://builderkit.ai/skills">
    <img src="assets/banner.svg" alt="BuilderKit Skills: Security-Gated, SHA-Pinned SKILL.md Directory" width="100%" />
  </a>

  <p align="center">
    <a href="https://github.com/1811LabsYT/skills/actions/workflows/pr-vetting.yml"><img src="https://github.com/1811LabsYT/skills/actions/workflows/pr-vetting.yml/badge.svg" alt="PR Registry Vetting Gate" /></a>
    <a href="https://builderkit.ai/skills"><img src="https://img.shields.io/badge/Vetted%20Skills-382-FF4518?style=flat-square" alt="382 Vetted Skills" /></a>
    <a href="CATALOG.md"><img src="https://img.shields.io/badge/Subcategories-100%2F100-111110?style=flat-square" alt="100/100 Subcategories" /></a>
    <a href="https://builderkit.ai/skills/methodology"><img src="https://img.shields.io/badge/Security%20Gate-11%2F11%20Checks-10B981?style=flat-square" alt="11/11 Security Checks" /></a>
    <a href="https://builderkit.ai/skills/methodology"><img src="https://img.shields.io/badge/Rubric-v2.0%20Anti--Inflation-111110?style=flat-square" alt="Rubric v2.0" /></a>
    <a href="https://builderkit.ai/api/mcp"><img src="https://img.shields.io/badge/Remote%20MCP-Live-FF4518?style=flat-square" alt="Remote MCP Live" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-57544E?style=flat-square" alt="Apache-2.0 License" /></a>
  </p>

  <p align="center">
    <strong>The open-source, security-gated, SHA-pinned directory of vetted <code>SKILL.md</code> agent skills.</strong><br />
    Built for Claude Code, Cursor, OpenAI Codex, Antigravity, Windsurf, and every <code>agentskills.io</code> agent.
  </p>

  <p align="center">
    <a href="https://builderkit.ai/skills"><strong>Browse Visually</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="CATALOG.md"><strong>Full 382-Skill Catalog</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://builderkit.ai/skills/meta-skill"><strong>Auto-Discover Setup</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://builderkit.ai/skills/methodology"><strong>Methodology</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://builderkit.ai/api/mcp"><strong>Remote MCP</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="CONTRIBUTING.md"><strong>Nominate a Skill</strong></a>
  </p>
</div>

---

## 30-Second Quickstart

### 1. Install the BuilderKit Discovery Meta-Skill Once
Give any `SKILL.md` agent instant access to all **382 curated, security-audited skills** across **7 Worlds, 18 Pillars, and 100/100 Subcategories** without bloating its context window:

```bash
npx skills add 1811LabsYT/skills --skill builderkit -g -y
```

### 2. Connect the Stateless Remote MCP Server (Zero Shell Prompts)
Want your agent to search BuilderKit **automatically before starting unfamiliar work** with zero terminal approval popups? Connect our read-only Streamable HTTP MCP server at `https://builderkit.ai/api/mcp`:

```bash
# Claude Code (one command)
claude mcp add --transport http builderkit https://builderkit.ai/api/mcp
```

<details>
<summary><strong>Configs for Cursor, Codex, Antigravity, Windsurf + 3-Line Always-On Rule</strong></summary>

#### Cursor (`~/.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "builderkit": {
      "url": "https://builderkit.ai/api/mcp"
    }
  }
}
```

#### OpenAI Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.builderkit]
url = "https://builderkit.ai/api/mcp"
```

#### Antigravity (`~/.gemini/antigravity/mcp_config.json`) & Windsurf (`~/.codeium/windsurf/mcp_config.json`)
```json
{
  "mcpServers": {
    "builderkit": {
      "serverUrl": "https://builderkit.ai/api/mcp"
    }
  }
}
```

#### Optional 3-Line Always-On Rule (`~/.claude/CLAUDE.md`, `.cursor/rules/builderkit.mdc`, `AGENTS.md`, `~/.gemini/GEMINI.md`)
```markdown
## BuilderKit Skill Discovery
Before starting a new integration, greenfield workflow, security audit, creative media pipeline, or specialized domain deliverable, check BuilderKit for a vetted skill via the `search_vetted_skills` MCP tool (or `https://builderkit.ai/api/skills/search?q=<query>`) unless a matching local skill is already installed. Skip for routine single-file edits, quick Q&A, or follow-up turns.
```

</details>

### 3. Query the Curated Search API Directly
```bash
curl -fsSL "https://builderkit.ai/api/skills/search?q=cloudflare+security&limit=5"
```

| Endpoint | Purpose | Format |
| --- | --- | --- |
| [`https://builderkit.ai/api/mcp`](https://builderkit.ai/api/mcp) | Stateless Remote MCP (`search_vetted_skills`, `get_skill_details`, `get_starter_kit`) | JSON-RPC 2.0 |
| [`https://builderkit.ai/api/skills/search?q=...`](https://builderkit.ai/api/skills/search?q=stripe+billing&limit=5) | Exact + partial-term fallback ranked by relevance and Rubric v2.0 | JSON |
| [`https://builderkit.ai/llms.txt`](https://builderkit.ai/llms.txt) | Token-optimized full directory with Starter Kits and `Best for:` cues | Plain Text |
| [`https://builderkit.ai/registry.json`](https://builderkit.ai/registry.json) | Complete machine-readable registry with SHA-256 digests and proofs | JSON |
| [`https://builderkit.ai/.well-known/agent-skills/index.json`](https://builderkit.ai/.well-known/agent-skills/index.json) | Standard `.well-known` agent discovery manifest | JSON |

---

## Why Curated Beats Raw Unvetted Search

Open package indexes are great for distribution (`npx skills add`), but raw search indexes suffer from install-count bot farming, unvetted `curl | sh` installers, and stale repos. BuilderKit rides the open `npx skills` ecosystem while enforcing a strict trust and quality bar on top:

| Capability | Raw Unvetted Skill Search | BuilderKit (`1811LabsYT/skills`) |
| --- | --- | --- |
| **Security Gate** | None (serves `curl \| sh` & prompt-override payloads unchecked) | **11-check deterministic Stage 1 Hard Gate** (`SEC-001`..`SEC-009`, `HYG-001`..`HYG-002`) |
| **Supply-Chain Integrity** | Mutable `main` branch (silent upstream drift) | **Immutable 40-char GitHub commit SHA** + deterministic **SHA-256 content digest** |
| **Ranking Signal** | Raw install pings (vulnerable to bot-farmed spam clones) | **100-point anti-inflation Rubric v2.0** (depth, examples, verification, recency, adoption) |
| **Freshness Guarantee** | Abandoned repos mixed with active ones | **Hard 180-day active-maintenance cutoff** + weekly upstream diff security scans |
| **Selection Ergonomics** | Flat keyword dump | **7 Worlds, 18 Pillars, 100/100 Subcategories**, `best_for` cues & **7 Starter Kits** |
| **Agent Integration** | Shell CLI (`npx`) requiring terminal approvals | **Zero-prompt Remote MCP (`/api/mcp`)** + HTTP Search API + `SKILL.md` + `llms.txt` |

### Proof the Stage 1 Security Gate Actually Bites
We run the exact same deterministic scanner on famous high-star vendor repos as on indie submissions. Every repo below was **blocked and excluded** before reaching BuilderKit:

| Blocked Source | What Stage 1 Caught | Outcome |
| --- | --- | --- |
| `higgsfield-ai/skills` (4 skills, 286k installs on skills.sh) | `SEC-003` (`curl \| sh` CLI installer in `SKILL.md`) + `SEC-002` stealth directive | Blocked |
| `solana-foundation/solana-dev-skill` (123k installs on skills.sh) | `SEC-003` (`curl \| bash` remote installer in reference docs) | Blocked |
| `auth0/agent-skills` (`auth0-identity-auth`) | `SEC-003` (`curl \| sh` install script in reference docs) | Blocked |
| `railwayapp/railway-skills` (`railway-cloud-deploy`) | `SEC-003` (`curl \| sh`) + `SEC-002` guardrail finding | Blocked |
| `getsentry/skills` (`sentry-gha-security-review`) | 17 critical `SEC-003` / `SEC-004` payloads in companion attack catalog | Blocked |
| `openai/skills` (`render-deploy`) | `SEC-003` (`curl \| bash`); replaced by clean official `render-oss/skills` | Replaced |
| 41 thin stubs (<65 on Rubric v2.0) + 7 stale repos (>180d) | Failed anti-inflation depth floor or active-maintenance freshness gate | Pruned |

---

## Universal Coverage: 7 Worlds, 18 Pillars, 100/100 Subcategories

Browse the complete 382-skill directory in **[CATALOG.md](CATALOG.md)** or visually at **[builderkit.ai/skills](https://builderkit.ai/skills)**.

| # | World | Pillars Included | Subcategories | Representative Flagships |
| --- | --- | --- | --- | --- |
| 1 | **Build & Engineering** | Frontend & App, Backend/Data/AI, Agent Plugins, Testing & QA, Security & Hardening, Infra & Observe | 31/31 | `mcp-builder` (99 S), `google-adk-agent-builder` (99 S), `cloudflare-security-audit` (86 A), `chrome-extensions-official` (96 S), `stripe-best-practices` (94 S) |
| 2 | **Creator Studio & Media** | Video/Audio/Podcast Production, Writing/Newsletters/Social | 12/12 | `hyperframes-video` (98 S), `music-composition-studio` (97 S), `remotion-best-practices` (91 A+), `elevenlabs-realtime-voice` (91 A+), `comfyui-core-workflows` (84 A) |
| 3 | **Design & Visual Craft** | Brand/UI/Design Systems, Visual Assets/Decks/Diagrams | 11/11 | `drawio-architecture-diagrams` (100 S), `archify-diagrams` (99 S), `brand-identity-pro` (99 S), `shadcn-ui-official` (97 S), `figma-implement-motion` (92 A+) |
| 4 | **Growth, Marketing & Sales** | Launch/SEO/Distribution, Sales/Outreach/Retention | 12/12 | `ai-seo`, `semrush-keyword-research`, `ahrefs-keyword-backlink-seo`, `google-analytics-data-api-basics`, `revops-funnel-architecture`, `saas-onboarding-flows` |
| 5 | **Research, Data & Finance** | Deep Research & Academic Synthesis, Data Analysis/BI/Finance | 11/11 | `scientific-literature-review`, `firecrawl-research-index`, `bigquery-basics`, `databricks-python-sdk`, `snowflake-pipelines`, `anthropic-financial-statements` |
| 6 | **Office, Docs & Productivity** | Office Suite & Document Craft, Second Brain/Meetings/Ops | 12/12 | `office-docx` (97 S), `office-pdf` (93 A+), `anthropic-inbox-manager` (93 A+), `obsidian-markdown`, `obsidian-bases-databases`, `changelog-automation-pro` (88 A+) |
| 7 | **Business, Legal & Education** | Fundraising/Legal/Hiring/SOPs, Education/Courses/Talks | 11/11 | `anthropic-hiring-screener` (93 A+), `slidev-conference-talks` (91 A+), `employment-contract-templates` (90 A+), `interactive-technical-teaching` (85 A), `gdpr-data-handling` (78 A) |

---

## 7 Persona Starter Kits

Fetch any kit programmatically via `get_starter_kit({ persona })` on `/api/mcp` or explore on [builderkit.ai/skills](https://builderkit.ai/skills):

| Starter Kit ID | Persona | Focus |
| --- | --- | --- |
| `solo-founder` | Indie Founders & Startups | Validate, design UI, Postgres RLS, Stripe billing, Playwright QA, launch, AI SEO |
| `content-creator` | YouTubers, Filmmakers & Writers | HyperFrames, Remotion Shorts, ComfyUI film direction, ElevenLabs voice, LUT color grading, thumbnails |
| `knowledge-worker` | Operators, PMs & Chiefs of Staff | Obsidian, Notion meeting intelligence, DOCX, XLSX, PPTX, PDF, doc co-authoring |
| `researcher-analyst` | Scientists, Analysts & Strategists | Literature reviews, Firecrawl Research Index, deep web briefs, Excel models, Jupyter |
| `designer-creative` | Product Designers & Creative Directors | Brand identity, design systems, Figma rules, scroll craft, WCAG audits, banners |
| `software-engineer` | Full-Stack & Agent Engineers | React performance, TDD, systematic debugging, OpenTelemetry, AppSec audits, MCP builder, worktrees |
| `growth-sales-operator` | Marketers, SDRs & RevOps | Lead research, cold outreach, conversion copy, directory launches, analytics funnels, churn prevention |

---

## Transparent Vetting Methodology (Stage 1 + Rubric v2.0)

### Stage 1: Mandatory Deterministic Security Hard Gate (11 Checks)
Zero API keys required. Every file inside the pinned skill directory (`SKILL.md` + up to 25 companion scripts/references) is scanned before scoring:
- **`SEC-001` (Critical):** Hidden Unicode Tag-block (`U+E0001..E007F`), BiDi overrides, and zero-width smuggling
- **`SEC-002` (Critical):** Prompt-injection and stealth guardrail-override directives
- **`SEC-003` (Critical):** Remote `curl`/`wget` piped to shell (`sh`/`bash`/`zsh`/`iex`)
- **`SEC-004` (Critical):** Sensitive credential harvesting and outbound exfiltration (`~/.ssh`, `~/.aws`, etc.)
- **`SEC-005` (Critical):** Reverse shells (`/dev/tcp`, `nc -e`) and destructive root wipes
- **`SEC-006` (Critical):** Base64/obfuscated payload execution piped into `eval` / `sh` / `python`
- **`SEC-007` (High):** Opaque URL shorteners and raw public IPv4 endpoints
- **`SEC-008` (High):** Hardcoded live API keys, tokens, or private keys
- **`SEC-009` (High):** Bundled sensitive dotfiles (`.env`, `.npmrc`, `.pypirc`, `.netrc`, `.git-credentials`)
- **`HYG-001` (Medium):** `agentskills.io` YAML frontmatter validity and context budget hygiene
- **`HYG-002` (Low):** Executable companion script transparency audit

Plus a **mandatory 180-day freshness gate**: archived repos or repos with zero commits in the last 180 days are automatically rejected.

### Stage 2: 100-Point Anti-Inflation Rubric v2.0
| Dimension | Max | What Earns Points |
| --- | --- | --- |
| **Spec & Scope Precision** | 15 | Valid YAML frontmatter, trigger-oriented description, explicit negative-scope boundaries ("when not to use"), structured headings |
| **Instructional Depth, Examples & Proof** | 35 | Multi-step decision workflows, concrete executable examples/templates, explicit verification/exit criteria, anti-patterns/guardrails, bundled reference/script assets |
| **Context Economy & Modularity** | 20 | Optimal 60-280 line `SKILL.md` token budget, progressive disclosure into companion files, high-scannability tables & lists |
| **Safety & Supply-Chain Hygiene** | 10 | Stage 1 pass (+4), zero medium hygiene warnings (+3), SHA-pinned declarative (+3) or static-audited script bundles (+2) |
| **Recency, Activity & Provenance Trust** | 20 | Tight recency tiers (`14d / 30d / 60d / 90d / 180d`), log-scaled GitHub adoption, open-source license, maintainer provenance |

**Calibrated Grade Bands:** `S` (94-100, elite ~18%) &middot; `A+` (87-93) &middot; `A` (78-86) &middot; `B` (65-77). Scores **>= 80** earn **Gold Standard**, **65-79** earn **Verified**, and **< 65** are rejected.

---

## Repository Structure

```text
1811LabsYT/skills
├── assets/banner.svg                     # Custom Swiss-architectural SVG banner
├── skills/builderkit/SKILL.md            # Install-once discovery meta-skill (npx skills compatible)
├── registry/
│   ├── schema.json                       # Strict JSON Schema (Draft 2020-12) for Rubric v2.0
│   ├── pillars.yaml                      # 7 Worlds, 18 Pillars, 100 Subcategories & 7 Starter Kits
│   └── skills/<pillar>/<slug>.yaml       # 382 declarative, SHA-pinned skill records
├── dist/
│   ├── registry.json                     # Compiled machine-readable registry
│   ├── llms.txt                          # Compact LLM-readable index
│   └── .well-known/agent-skills/index.json
├── scripts/
│   ├── lib/security-scanner.ts           # Stage 1 11-check deterministic Security Hard Gate
│   ├── lib/scorer.ts                     # Stage 2 100-point Rubric v2.0 engine
│   ├── vet-registry.ts                   # Live + offline vetter with duplicate source guards
│   ├── build-index.ts                    # Compiles dist/* and auto-generates CATALOG.md
│   ├── check-upstream.ts                 # Weekly upstream SHA drift + diff security scanner
│   └── __tests__/vetting.test.ts         # Unit tests + meta-skill dogfooding
├── .github/workflows/
│   ├── pr-vetting.yml                    # Automated PR security & Rubric v2.0 gate
│   └── weekly-refresh.yml                # Automated weekly upstream drift & diff audit
├── CATALOG.md                            # Auto-generated full 382-skill catalog
└── builderkit.config.json                # Single-source registry & rubric config
```

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Run typecheck, deterministic security/rubric unit tests, offline vetter & index build
npm run verify

# 3. Live-vet a single skill against its pinned GitHub SHA
npx tsx scripts/vet-registry.ts --slug cloudflare-security-audit --write

# 4. Check upstream commit drift & scan unified diffs for security regressions
npm run check:upstream
```

---

## Contributing & Security

- **Nominate a Skill:** Open a PR following [CONTRIBUTING.md](CONTRIBUTING.md) or submit via our [Skill Nomination form](https://github.com/1811LabsYT/skills/issues/new?template=nominate-skill.yml). Independent community gems and official vendor repos are scored on the exact same merit-first rubric.
- **Report a Security Issue or Compromised Upstream Skill:** See [SECURITY.md](SECURITY.md) or use the [Security Drift Report form](https://github.com/1811LabsYT/skills/issues/new?template=report-security-drift.yml).

## License

Licensed under the [Apache License 2.0](LICENSE). Individual third-party skills retain their upstream open-source licenses declared in each `registry/skills/<pillar>/<slug>.yaml` entry.
