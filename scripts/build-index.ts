import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  createSkillValidator,
  loadAllSkills,
  loadConfig,
  loadTaxonomy,
  REPO_ROOT,
} from "./lib/registry-io.js";
import type {
  BuilderKitConfig,
  PillarDefinition,
  SkillEntry,
  StarterKitDefinition,
  WorldDefinition,
} from "./lib/types.js";

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function buildLlmsTxt(
  config: BuilderKitConfig,
  worlds: WorldDefinition[],
  starterKits: StarterKitDefinition[],
  pillars: PillarDefinition[],
  skills: SkillEntry[]
): string {
  const totalSubcategories = pillars.reduce((a, p) => a + p.subcategories.length, 0);
  const coveredSubcategories = new Set(skills.map((s) => `${s.pillar}/${s.subcategory}`)).size;

  const lines: string[] = [
    `# ${config.brand} (${config.domain})`,
    ``,
    `> ${config.tagline}`,
    `> Open-source GitHub registry: https://github.com/${config.repository}`,
    `> Stateless Remote MCP Server: ${config.domain}/api/mcp`,
    `> Curated Instant Search API: ${config.domain}/api/skills/search?q=<query>`,
    `> Full machine-readable index: ${config.domain}/registry.json`,
    `> Well-known agent discovery: ${config.domain}/.well-known/agent-skills/index.json`,
    `> Install the discovery meta-skill once: npx skills add ${config.repository} --skill ${config.metaSkillName} -g -y`,
    ``,
    `## Registry Summary`,
    `- Vetted Skills: ${skills.length}`,
    `- Architecture: ${worlds.length} Worlds -> ${pillars.length} Universal Pillars -> ${totalSubcategories} Subcategories (${coveredSubcategories} covered, ${totalSubcategories - coveredSubcategories} open for PR)`,
    `- Persona Starter Kits: ${starterKits.length}`,
    `- Security Policy: 100% deterministic static hard gate + immutable 40-char commit SHA pinning + merit-first 100-point rubric`,
    ``,
    `## Persona Starter Kits`,
    ...starterKits.map(
      (k) => `- **${k.name}** (${k.persona}): ${k.tagline} | Skills: ${k.featured_slugs.map((s) => `\`${s}\``).join(", ")}`
    ),
    ``,
  ];

  for (const world of worlds) {
    const worldPillars = pillars.filter((p) => p.world === world.id);
    lines.push(`# World ${world.order}: ${world.name} (\`${world.id}\`)`);
    lines.push(`${world.tagline}`);
    lines.push(``);

    for (const pillar of worldPillars) {
      const pillarSkills = skills.filter((s) => s.pillar === pillar.id);
      lines.push(`## ${pillar.order}. ${pillar.name} (\`${pillar.id}\`)`);
      lines.push(`${pillar.tagline}`);
      lines.push(``);
      if (pillarSkills.length === 0) {
        lines.push(`_Open for community PR nominations._`);
        lines.push(``);
        continue;
      }
      for (const s of pillarSkills) {
        const score = s.vetting?.score.total ?? 0;
        const grade = s.vetting?.score.grade ?? "N/A";
        const status = s.vetting?.status ?? "unvetted";
        lines.push(
          `- **${s.name}** (\`${s.slug}\`, \`${s.subcategory}\`) [${status.toUpperCase()} ${score}/100 ${grade}]: ${s.summary}`
        );
        lines.push(`  - Best for: ${s.best_for}`);
        lines.push(`  - Install: \`${s.install.npx_skills}\``);
        lines.push(
          `  - Source: https://github.com/${s.source.repo}/blob/${s.source.pinned_sha}/${s.source.skill_file} (sha: \`${s.source.pinned_sha.slice(0, 12)}\`)`
        );
        lines.push(`  - Details: ${config.domain}/skills/${s.slug}`);
      }
      lines.push(``);
    }
  }

  return lines.join("\n");
}

function buildWellKnownIndex(config: BuilderKitConfig, skills: SkillEntry[]) {
  const metaSkillPath = path.join(REPO_ROOT, config.metaSkillPath, "SKILL.md");
  const metaContent = fs.existsSync(metaSkillPath)
    ? fs.readFileSync(metaSkillPath, "utf8")
    : "";
  const metaSha256 = crypto.createHash("sha256").update(metaContent).digest("hex");

  return {
    $schema: "https://agentskills.io/schemas/well-known-index.v1.json",
    name: config.brand,
    description: config.tagline,
    homepage: config.domain,
    repository: `https://github.com/${config.repository}`,
    registry_url: `${config.domain}/registry.json`,
    llms_txt_url: `${config.domain}/llms.txt`,
    skills: [
      {
        name: config.metaSkillName,
        description:
          "Install-once discovery meta-skill that lets any AI agent query BuilderKit's universal directory across 7 Worlds & 18 Pillars and select contextually among vetted, SHA-pinned SKILL.md packages.",
        url: `https://raw.githubusercontent.com/${config.repository}/${config.defaultBranch}/${config.metaSkillPath}/SKILL.md`,
        homepage: `${config.domain}/skills/meta-skill`,
        digest: `sha256:${metaSha256}`,
        install: `npx skills add ${config.repository} --skill ${config.metaSkillName}`,
      },
      ...skills.map((s) => ({
        name: s.slug,
        title: s.name,
        pillar: s.pillar,
        subcategory: s.subcategory,
        lifecycle_stage: s.lifecycle_stage,
        description: s.summary,
        best_for: s.best_for,
        url: `https://raw.githubusercontent.com/${s.source.repo}/${s.source.pinned_sha}/${s.source.skill_file}`,
        homepage: `${config.domain}/skills/${s.slug}`,
        digest: s.vetting ? `sha256:${s.vetting.content_sha256}` : null,
        score: s.vetting?.score.total ?? null,
        grade: s.vetting?.score.grade ?? null,
        status: s.vetting?.status ?? null,
        pinned_sha: s.source.pinned_sha,
        install: s.install.npx_skills,
      })),
    ],
  };
}

function main() {
  const config = loadConfig();
  const { worlds, starter_kits, pillars } = loadTaxonomy();
  const validate = createSkillValidator();
  const loaded = loadAllSkills();

  const skills: SkillEntry[] = [];
  for (const item of loaded) {
    const check = validate(item.entry);
    if (!check.valid) {
      console.error(`Schema error in ${item.relativePath}:`);
      for (const e of check.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    if (!item.entry.vetting || !item.entry.vetting.security_gate.passed) {
      console.error(
        `Refusing to publish unvetted or failed skill '${item.entry.slug}'. Run 'npm run vet' first.`
      );
      process.exit(1);
    }
    skills.push(item.entry);
  }

  const slugSet = new Set(skills.map((s) => s.slug));
  const sanitizedKits = starter_kits.map((kit) => ({
    ...kit,
    featured_slugs: kit.featured_slugs.filter((s) => slugSet.has(s)),
  }));

  const pillarOrder = new Map(pillars.map((p) => [p.id, p.order]));
  skills.sort((a, b) => {
    const pa = pillarOrder.get(a.pillar) ?? 99;
    const pb = pillarOrder.get(b.pillar) ?? 99;
    if (pa !== pb) return pa - pb;
    const sa = a.vetting?.score.total ?? 0;
    const sb = b.vetting?.score.total ?? 0;
    if (sb !== sa) return sb - sa;
    return a.slug.localeCompare(b.slug);
  });

  const avgScore =
    skills.length > 0
      ? Math.round(
          (skills.reduce((acc, s) => acc + (s.vetting?.score.total ?? 0), 0) / skills.length) * 10
        ) / 10
      : 0;

  const goldCount = skills.filter((s) => s.vetting?.status === "gold").length;
  const totalSubcategories = pillars.reduce((a, p) => a + p.subcategories.length, 0);
  const coveredSubcategories = new Set(skills.map((s) => `${s.pillar}/${s.subcategory}`)).size;
  const uniqueRepos = new Set(skills.map((s) => s.source.repo.toLowerCase())).size;
  const communityCount = skills.filter((s) => s.source.author_type !== "official").length;

  const latestVettedAt = skills
    .map((s) => s.vetting?.vetted_at ?? "")
    .filter(Boolean)
    .sort()
    .pop() ?? new Date().toISOString();

  const registryPayload = {
    schema_version: "2.0.0",
    generated_at: latestVettedAt,
    brand: config.brand,
    domain: config.domain,
    repository: config.repository,
    meta_skill_install: `npx skills add ${config.repository} --skill ${config.metaSkillName}`,
    stats: {
      total_skills: skills.length,
      gold_skills: goldCount,
      worlds_count: worlds.length,
      pillars_count: pillars.length,
      subcategories_total: totalSubcategories,
      subcategories_covered: coveredSubcategories,
      unique_repos: uniqueRepos,
      community_skills: communityCount,
      average_score: avgScore,
      security_gate_pass_rate: 100,
    },
    worlds,
    starter_kits: sanitizedKits,
    pillars,
    skills,
  };

  const distDir = path.join(REPO_ROOT, "dist");
  const wellKnownDir = path.join(distDir, ".well-known", "agent-skills");

  ensureDir(distDir);
  ensureDir(wellKnownDir);

  fs.writeFileSync(
    path.join(distDir, "registry.json"),
    JSON.stringify(registryPayload, null, 2) + "\n",
    "utf8"
  );

  fs.writeFileSync(
    path.join(distDir, "llms.txt"),
    buildLlmsTxt(config, worlds, sanitizedKits, pillars, skills),
    "utf8"
  );

  fs.writeFileSync(
    path.join(wellKnownDir, "index.json"),
    JSON.stringify(buildWellKnownIndex(config, skills), null, 2) + "\n",
    "utf8"
  );

  fs.writeFileSync(
    path.join(REPO_ROOT, "CATALOG.md"),
    buildCatalogMarkdown(config, worlds, pillars, skills, {
      goldCount,
      avgScore,
      uniqueRepos,
      coveredSubcategories,
      totalSubcategories,
    }),
    "utf8"
  );

  console.log(
    `Built deterministic index: ${skills.length} skills (${goldCount} Gold-Standard, avg ${avgScore}/100) across ${worlds.length} Worlds, ${pillars.length} Pillars, ${coveredSubcategories}/${totalSubcategories} Subcategories (${uniqueRepos} repos, ${communityCount} indie/community):`
  );
  console.log(`  - dist/registry.json`);
  console.log(`  - dist/llms.txt`);
  console.log(`  - dist/.well-known/agent-skills/index.json`);
  console.log(`  - CATALOG.md`);
}

function buildCatalogMarkdown(
  config: BuilderKitConfig,
  worlds: WorldDefinition[],
  pillars: PillarDefinition[],
  skills: SkillEntry[],
  stats: {
    goldCount: number;
    avgScore: number;
    uniqueRepos: number;
    coveredSubcategories: number;
    totalSubcategories: number;
  }
): string {
  const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  const fmtStars = (n: number) =>
    n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);

  const lines: string[] = [
    `# BuilderKit Verified Skills Catalog`,
    ``,
    `> Auto-generated from \`registry/skills/\` by \`npm run build:index\`. Every entry below passed the 11-check Stage 1 Security Hard Gate, the 180-day active-maintenance freshness gate, immutable 40-char GitHub commit SHA pinning, and the 100-point merit rubric (>= 65/100).`,
    ``,
    `**${skills.length} Vetted Skills** | **${stats.goldCount} Gold-Standard (>=80)** | **Avg ${stats.avgScore}/100** | **${stats.coveredSubcategories}/${stats.totalSubcategories} Subcategories** | **${stats.uniqueRepos} Active Repos** | Browse visually at [${config.domain}/skills](${config.domain}/skills)`,
    ``,
    `## Table of Contents`,
    ``,
  ];

  for (const w of worlds) {
    const worldPillars = pillars.filter((p) => p.world === w.id);
    const count = skills.filter((s) => worldPillars.some((p) => p.id === s.pillar)).length;
    const anchor = w.name.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-");
    lines.push(`- [${w.name}](#${anchor}) (${count} skills)`);
  }
  lines.push(``);

  for (const w of worlds) {
    const worldPillars = pillars.filter((p) => p.world === w.id);
    lines.push(`---`, ``, `## ${w.name}`, ``, `${w.tagline}`, ``);
    for (const p of worldPillars) {
      const pillarSkills = skills
        .filter((s) => s.pillar === p.id)
        .sort(
          (a, b) =>
            (b.vetting?.score.total ?? 0) - (a.vetting?.score.total ?? 0) ||
            (b.vetting?.repo_signals.stars ?? 0) - (a.vetting?.repo_signals.stars ?? 0)
        );
      lines.push(`### ${p.name} (\`${p.id}\`)`, ``, `${p.tagline}`, ``);
      lines.push(`| Skill | Subcategory | Score | Author | Stars | Source | Best For |`);
      lines.push(`| --- | --- | --- | --- | --- | --- | --- |`);
      for (const s of pillarSkills) {
        const score = s.vetting?.score.total ?? 0;
        const grade = s.vetting?.score.grade ?? "B";
        const stars = fmtStars(s.vetting?.repo_signals.stars ?? 0);
        const typeTag = s.source.author_type === "official" ? "Official" : "Community";
        lines.push(
          `| [**${esc(s.name)}**](${config.domain}/skills/${s.slug}) | \`${s.subcategory}\` | **${score} ${grade}** | ${esc(s.source.author)} (${typeTag}) | ${stars} | [\`${s.source.repo}@${s.source.pinned_sha.slice(0, 7)}\`](${s.install.manual_url}) | ${esc(s.best_for)} |`
        );
      }
      lines.push(``);
    }
  }

  return lines.join("\n") + "\n";
}

main();
