import path from "node:path";
import { GitHubClient } from "./lib/github.js";
import {
  createSkillValidator,
  loadAllSkills,
  loadConfig,
  loadPillars,
  saveSkillEntry,
} from "./lib/registry-io.js";
import { computeBundleSha256, scanSkillBundle } from "./lib/security-scanner.js";
import { calculateGoldScore } from "./lib/scorer.js";
import type { LlmAuditReport, SkillEntry, VettingReport, VettingStatus } from "./lib/types.js";

/**
 * V2 Extension Hook: Semantic LLM Security & Quality Audit.
 * Disabled by default in V1 (ENABLE_LLM_AUDIT=false) so BuilderKit runs
 * 100% deterministically with zero API keys required.
 */
async function runOptionalLlmAuditHook(
  _entry: SkillEntry,
  _skillMdContent: string
): Promise<LlmAuditReport> {
  const enabled = process.env.ENABLE_LLM_AUDIT === "true";
  if (!enabled) {
    return {
      enabled: false,
      status: "disabled",
      note: "V1 deterministic vetting mode (ENABLE_LLM_AUDIT=false). Plug in Anthropic/OpenAI provider in V2.",
    };
  }

  // V2 placeholder: plug in Anthropic or OpenAI semantic prompt-injection & quality reviewer here
  return {
    enabled: true,
    status: "disabled",
    note: "ENABLE_LLM_AUDIT=true requested, but no V2 provider adapter is configured yet; fell back to deterministic Stage 1 + Stage 2 gates.",
  };
}

function getDaysSincePush(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
}

function parseArgs(argv: string[]) {
  const args = new Set(argv);
  let targetSlug: string | null = null;
  const slugIdx = argv.indexOf("--slug");
  if (slugIdx !== -1 && argv[slugIdx + 1]) {
    targetSlug = argv[slugIdx + 1];
  }
  return {
    write: args.has("--write"),
    check: args.has("--check"),
    offline: args.has("--offline"),
    unvettedOnly: args.has("--unvetted"),
    targetSlug,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  const pillars = loadPillars();
  const pillarMap = new Map(pillars.map((p) => [p.id, p]));
  const validateSchema = createSkillValidator();
  const allLoaded = loadAllSkills();

  if (allLoaded.length === 0) {
    console.error("ERROR: No skill YAML files found under registry/skills/.");
    process.exit(1);
  }

  const loaded = opts.targetSlug
    ? allLoaded.filter((item) => item.entry.slug === opts.targetSlug)
    : opts.unvettedOnly
      ? allLoaded.filter((item) => !item.entry.vetting)
      : allLoaded;

  if (loaded.length === 0) {
    console.error(`ERROR: Skill slug '${opts.targetSlug}' not found.`);
    process.exit(1);
  }

  // Check duplicate slugs, duplicate upstream (repo, skill_file), & folder/pillar alignment across entire registry
  const seenSlugs = new Set<string>();
  const seenUpstream = new Map<string, string>();
  let fatalErrors = 0;

  for (const item of allLoaded) {
    if (seenSlugs.has(item.entry.slug)) {
      console.error(`FAIL [${item.relativePath}]: Duplicate slug '${item.entry.slug}'`);
      fatalErrors++;
    }
    seenSlugs.add(item.entry.slug);

    const upstreamKey = `${item.entry.source.repo.toLowerCase()}::${item.entry.source.skill_file}`;
    const existingSlug = seenUpstream.get(upstreamKey);
    if (existingSlug) {
      console.error(
        `FAIL [${item.relativePath}]: Duplicate upstream source '${upstreamKey}' (already used by '${existingSlug}')`
      );
      fatalErrors++;
    } else {
      seenUpstream.set(upstreamKey, item.entry.slug);
    }

    const expectedDir = path.join("registry", "skills", item.entry.pillar);
    const actualDir = path.dirname(item.relativePath);
    if (actualDir !== expectedDir) {
      console.error(
        `FAIL [${item.relativePath}]: File is in '${actualDir}' but pillar is '${item.entry.pillar}'`
      );
      fatalErrors++;
    }

    const expectedBase = `${item.entry.slug}.yaml`;
    if (path.basename(item.relativePath) !== expectedBase) {
      console.error(
        `FAIL [${item.relativePath}]: Filename must match slug '${expectedBase}'`
      );
      fatalErrors++;
    }

    const pillarDef = pillarMap.get(item.entry.pillar);
    if (!pillarDef || !pillarDef.subcategories.includes(item.entry.subcategory)) {
      console.error(
        `FAIL [${item.relativePath}]: Subcategory '${item.entry.subcategory}' is not listed under pillar '${item.entry.pillar}'`
      );
      fatalErrors++;
    }
  }

  const github = new GitHubClient();
  console.log(
    `BuilderKit Vetter v${config.vetting.scannerVersion} | Skills: ${loaded.length} | Mode: ${
      opts.offline ? "offline-check" : opts.write ? "live-vet + write" : "live-check"
    } | GitHub Auth: ${github.hasToken ? "token" : "unauthenticated"} | LLM Audit: ${
      process.env.ENABLE_LLM_AUDIT === "true" ? "enabled" : "disabled (V1 deterministic)"
    }`
  );
  console.log("─".repeat(88));

  let passedCount = 0;
  let goldCount = 0;

  for (const item of loaded) {
    const { entry, filePath, relativePath } = item;

    // Schema check pre-vetting (when --write is set, validate without any stale prior vetting block so rubric upgrades work cleanly)
    const preCheckTarget = opts.write ? { ...entry, vetting: undefined } : entry;
    const preCheck = validateSchema(preCheckTarget);
    if (!preCheck.valid) {
      console.error(`FAIL [${entry.slug}] Schema validation errors in ${relativePath}:`);
      for (const e of preCheck.errors) console.error(`  - ${e}`);
      fatalErrors++;
      continue;
    }

    if (opts.offline) {
      if (!entry.vetting) {
        console.error(`FAIL [${entry.slug}]: Missing vetting block in offline check mode.`);
        fatalErrors++;
        continue;
      }
      if (!entry.vetting.security_gate.passed) {
        console.error(`FAIL [${entry.slug}]: Security gate marked FAILED.`);
        fatalErrors++;
        continue;
      }
      if (entry.vetting.score.total < config.vetting.minVerifiedScore) {
        console.error(
          `FAIL [${entry.slug}]: Score ${entry.vetting.score.total} < minimum ${config.vetting.minVerifiedScore}.`
        );
        fatalErrors++;
        continue;
      }
      const maxAge = config.vetting.maxRepoAgeDays ?? 180;
      const offlineAge = getDaysSincePush(entry.vetting.repo_signals.last_pushed_at);
      if (entry.vetting.repo_signals.archived) {
        console.error(`FAIL [${entry.slug}]: Upstream repo is archived.`);
        fatalErrors++;
        continue;
      }
      if (offlineAge !== null && offlineAge > maxAge) {
        console.error(
          `FAIL [${entry.slug}]: Upstream repo is stale (${offlineAge}d since last push > ${maxAge}d limit).`
        );
        fatalErrors++;
        continue;
      }
      passedCount++;
      if (entry.vetting.status === "gold") goldCount++;
      console.log(
        `PASS [${entry.slug.padEnd(32)}] ${entry.vetting.status.toUpperCase().padEnd(8)} ${String(
          entry.vetting.score.total
        ).padStart(3)}/100 (${entry.vetting.score.grade}) sha256:${entry.vetting.content_sha256.slice(0, 10)}`
      );
      continue;
    }

    // Live fetch from pinned SHA on GitHub
    try {
      const bundle = await github.fetchSkillBundle(
        entry.source.repo,
        entry.source.pinned_sha,
        entry.source.path,
        entry.source.skill_file
      );

      const contentSha256 = computeBundleSha256(bundle.files);
      const securityGate = scanSkillBundle(bundle.files);
      const score = calculateGoldScore({
        skillMdContent: bundle.skillMdContent,
        files: bundle.files,
        securityGate,
        pinnedSha: entry.source.pinned_sha,
        authorType: entry.source.author_type,
        declaredLicense: entry.source.license,
        repoSignals: bundle.repoSignals,
      });
      const llmAudit = await runOptionalLlmAuditHook(entry, bundle.skillMdContent);

      let status: VettingStatus;
      if (!securityGate.passed) {
        status = "rejected";
      } else if (score.total >= config.vetting.minGoldScore) {
        status = "gold";
      } else if (score.total >= config.vetting.minVerifiedScore) {
        status = "verified";
      } else {
        status = "flagged";
      }

      const vettingReport: VettingReport = {
        status,
        vetted_at:
          opts.check && entry.vetting?.content_sha256 === contentSha256
            ? entry.vetting.vetted_at
            : new Date().toISOString(),
        scanner_version: config.vetting.scannerVersion,
        content_sha256: contentSha256,
        files_scanned: bundle.files.length,
        skill_md_lines: bundle.skillMdContent.split(/\r?\n/).length,
        skill_md_bytes: Buffer.byteLength(bundle.skillMdContent, "utf8"),
        security_gate: securityGate,
        score,
        repo_signals: bundle.repoSignals,
        llm_audit: llmAudit,
      };

      if (opts.write) {
        entry.vetting = vettingReport;
        const postCheck = validateSchema(entry);
        if (!postCheck.valid) {
          console.error(`FAIL [${entry.slug}] Post-vet schema error:`);
          for (const e of postCheck.errors) console.error(`  - ${e}`);
          fatalErrors++;
          continue;
        }
        saveSkillEntry(filePath, entry);
      }

      if (opts.check) {
        if (!entry.vetting) {
          console.error(
            `FAIL [${entry.slug}]: No committed vetting report. Run 'npm run vet' first.`
          );
          fatalErrors++;
          continue;
        }
        if (entry.vetting.content_sha256 !== contentSha256) {
          console.error(
            `FAIL [${entry.slug}]: Content SHA-256 mismatch (recorded ${entry.vetting.content_sha256.slice(
              0,
              12
            )} vs live ${contentSha256.slice(0, 12)}). Run 'npm run vet'.`
          );
          fatalErrors++;
          continue;
        }
      }

      if (!securityGate.passed) {
        console.error(
          `BLOCKED [${entry.slug}]: Stage 1 Security Gate FAILED (${securityGate.critical_findings} critical, ${securityGate.high_findings} high)`
        );
        for (const w of securityGate.warnings.filter(
          (f) => f.severity === "critical" || f.severity === "high"
        )) {
          console.error(`  [${w.severity.toUpperCase()}] ${w.id} (${w.file}:${w.line ?? 0}): ${w.message}`);
          if (w.excerpt) console.error(`    > ${w.excerpt}`);
        }
        fatalErrors++;
        continue;
      }

      if (score.total < config.vetting.minVerifiedScore) {
        console.error(
          `FAIL [${entry.slug}]: Score ${score.total}/100 below minimum threshold (${config.vetting.minVerifiedScore}).`
        );
        fatalErrors++;
        continue;
      }

      const maxAge = config.vetting.maxRepoAgeDays ?? 180;
      const liveAge = getDaysSincePush(bundle.repoSignals.last_pushed_at);
      if (bundle.repoSignals.archived) {
        console.error(`FAIL [${entry.slug}]: Upstream repo is archived.`);
        fatalErrors++;
        continue;
      }
      if (liveAge !== null && liveAge > maxAge) {
        console.error(
          `FAIL [${entry.slug}]: Upstream repo is stale (${liveAge}d since last push > ${maxAge}d limit).`
        );
        fatalErrors++;
        continue;
      }

      passedCount++;
      if (status === "gold") goldCount++;
      console.log(
        `PASS [${entry.slug.padEnd(32)}] ${status.toUpperCase().padEnd(8)} ${String(
          score.total
        ).padStart(3)}/100 (${score.grade.padEnd(2)}) files:${String(bundle.files.length).padStart(
          2
        )} sha256:${contentSha256.slice(0, 10)}`
      );
    } catch (err) {
      console.error(
        `ERROR [${entry.slug}]: ${err instanceof Error ? err.message : String(err)}`
      );
      fatalErrors++;
    }
  }

  console.log("─".repeat(88));
  console.log(
    `Summary: ${passedCount}/${loaded.length} passed (${goldCount} Gold-Standard) | Errors: ${fatalErrors}`
  );

  if (fatalErrors > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
