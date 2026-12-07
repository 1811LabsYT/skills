import fs from "node:fs";
import path from "node:path";
import { GitHubClient } from "./lib/github.js";
import { loadAllSkills, REPO_ROOT } from "./lib/registry-io.js";
import { scanDiffPatch } from "./lib/security-scanner.js";
import type { SecurityFinding } from "./lib/types.js";

interface DriftEntry {
  slug: string;
  name: string;
  repo: string;
  path: string;
  pinnedSha: string;
  upstreamHeadSha: string;
  commitsBehind: number;
  skillFilesChanged: string[];
  securityAlerts: SecurityFinding[];
  status: "up-to-date" | "repo-moved-skill-unchanged" | "skill-changed-clean" | "skill-changed-security-alert" | "error";
  error?: string;
}

function parseArgs(argv: string[]) {
  let outMarkdown: string | null = null;
  let outJson: string | null = null;
  const mdIdx = argv.indexOf("--markdown");
  if (mdIdx !== -1 && argv[mdIdx + 1]) outMarkdown = argv[mdIdx + 1];
  const jsonIdx = argv.indexOf("--json");
  if (jsonIdx !== -1 && argv[jsonIdx + 1]) outJson = argv[jsonIdx + 1];
  return { outMarkdown, outJson };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const github = new GitHubClient();
  const loaded = loadAllSkills();
  const results: DriftEntry[] = [];

  console.log(`Checking upstream drift for ${loaded.length} vetted skills...`);

  for (const { entry } of loaded) {
    const normalizedPath =
      entry.source.path === "." ? "" : entry.source.path.replace(/^\/+|\/+$/g, "");
    const pathPrefix = normalizedPath ? `${normalizedPath}/` : "";

    try {
      const cmp = await github.compareCommits(
        entry.source.repo,
        entry.source.pinned_sha,
        entry.source.ref
      );

      if (cmp.headSha === entry.source.pinned_sha) {
        results.push({
          slug: entry.slug,
          name: entry.name,
          repo: entry.source.repo,
          path: normalizedPath,
          pinnedSha: entry.source.pinned_sha,
          upstreamHeadSha: cmp.headSha,
          commitsBehind: 0,
          skillFilesChanged: [],
          securityAlerts: [],
          status: "up-to-date",
        });
        continue;
      }

      const relevantFiles = cmp.changedFiles.filter(
        (f) => f.filename === entry.source.skill_file || f.filename.startsWith(pathPrefix)
      );

      if (relevantFiles.length === 0) {
        results.push({
          slug: entry.slug,
          name: entry.name,
          repo: entry.source.repo,
          path: normalizedPath,
          pinnedSha: entry.source.pinned_sha,
          upstreamHeadSha: cmp.headSha,
          commitsBehind: cmp.aheadBy,
          skillFilesChanged: [],
          securityAlerts: [],
          status: "repo-moved-skill-unchanged",
        });
        continue;
      }

      const securityAlerts: SecurityFinding[] = [];
      for (const file of relevantFiles) {
        if (file.patch) {
          securityAlerts.push(...scanDiffPatch(file.filename, file.patch));
        }
      }

      results.push({
        slug: entry.slug,
        name: entry.name,
        repo: entry.source.repo,
        path: normalizedPath,
        pinnedSha: entry.source.pinned_sha,
        upstreamHeadSha: cmp.headSha,
        commitsBehind: cmp.aheadBy,
        skillFilesChanged: relevantFiles.map((f) => f.filename),
        securityAlerts,
        status:
          securityAlerts.length > 0
            ? "skill-changed-security-alert"
            : "skill-changed-clean",
      });
    } catch (err) {
      results.push({
        slug: entry.slug,
        name: entry.name,
        repo: entry.source.repo,
        path: normalizedPath,
        pinnedSha: entry.source.pinned_sha,
        upstreamHeadSha: entry.source.pinned_sha,
        commitsBehind: 0,
        skillFilesChanged: [],
        securityAlerts: [],
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const securityBlocked = results.filter((r) => r.status === "skill-changed-security-alert");
  const cleanUpdates = results.filter((r) => r.status === "skill-changed-clean");
  const upToDate = results.filter(
    (r) => r.status === "up-to-date" || r.status === "repo-moved-skill-unchanged"
  );
  const errors = results.filter((r) => r.status === "error");

  const reportLines: string[] = [
    `# BuilderKit Weekly Upstream Drift Report`,
    ``,
    `Generated: ${new Date().toISOString()}`,
    ``,
    `- **Skills Checked:** ${results.length}`,
    `- **Up-to-date (no skill diff):** ${upToDate.length}`,
    `- **Upstream Skill Updates (diff scanned clean):** ${cleanUpdates.length}`,
    `- **Security Alerts in Upstream Diff:** ${securityBlocked.length}`,
    `- **Fetch Errors:** ${errors.length}`,
    ``,
  ];

  if (securityBlocked.length > 0) {
    reportLines.push(`## Security Alerts (DO NOT AUTO-BUMP)`);
    for (const item of securityBlocked) {
      reportLines.push(
        `### \`${item.slug}\` (${item.repo} \`${item.pinnedSha.slice(0, 7)}..${item.upstreamHeadSha.slice(0, 7)}\`)`
      );
      for (const alert of item.securityAlerts) {
        reportLines.push(
          `- **[${alert.severity.toUpperCase()}] ${alert.id}** in \`${alert.file}\`: ${alert.message}`
        );
      }
      reportLines.push(``);
    }
  }

  if (cleanUpdates.length > 0) {
    reportLines.push(`## Clean Upstream Skill Updates`);
    reportLines.push(`| Skill | Repo | Pinned | Upstream HEAD | Changed Files |`);
    reportLines.push(`| --- | --- | --- | --- | --- |`);
    for (const item of cleanUpdates) {
      reportLines.push(
        `| \`${item.slug}\` | \`${item.repo}\` | \`${item.pinnedSha.slice(0, 7)}\` | \`${item.upstreamHeadSha.slice(0, 7)}\` | ${item.skillFilesChanged.length} |`
      );
    }
    reportLines.push(``);
  }

  const markdown = reportLines.join("\n");
  console.log(markdown);

  if (opts.outMarkdown) {
    const full = path.resolve(REPO_ROOT, opts.outMarkdown);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, markdown, "utf8");
  }
  if (opts.outJson) {
    const full = path.resolve(REPO_ROOT, opts.outJson);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(
      full,
      JSON.stringify(
        {
          generated_at: new Date().toISOString(),
          summary: {
            total: results.length,
            up_to_date: upToDate.length,
            clean_updates: cleanUpdates.length,
            security_alerts: securityBlocked.length,
            errors: errors.length,
          },
          results,
        },
        null,
        2
      ) + "\n",
      "utf8"
    );
  }

  if (securityBlocked.length > 0) {
    process.exit(2);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
