import { execFileSync } from "node:child_process";
import type { FetchedSkillBundle, RepoSignals, ScannedSkillFile } from "./types.js";

const TEXT_EXTENSIONS = new Set([
  ".md",
  ".mdx",
  ".txt",
  ".yaml",
  ".yml",
  ".json",
  ".toml",
  ".sh",
  ".bash",
  ".zsh",
  ".py",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".rb",
  ".go",
  ".rs",
  ".sql",
  ".ps1",
]);

const MAX_COMPANION_FILES = 25;
const MAX_COMPANION_BYTES = 128 * 1024;

interface GitTreeEntry {
  path: string;
  type: "blob" | "tree" | string;
  size?: number;
}

interface GitHubRepoResponse {
  stargazers_count?: number;
  license?: { spdx_id?: string | null } | null;
  pushed_at?: string | null;
  archived?: boolean;
  default_branch?: string;
}

export interface UpstreamComparison {
  status: string;
  aheadBy: number;
  behindBy: number;
  headSha: string;
  changedFiles: Array<{
    filename: string;
    status: string;
    additions: number;
    deletions: number;
    patch?: string;
  }>;
}

export class GitHubClient {
  private readonly token: string | null;
  private readonly repoCache = new Map<string, RepoSignals & { defaultBranch: string }>();
  private readonly treeCache = new Map<string, GitTreeEntry[]>();

  constructor(explicitToken?: string) {
    this.token = explicitToken ?? resolveGitHubToken();
  }

  get hasToken(): boolean {
    return Boolean(this.token);
  }

  private headers(accept = "application/vnd.github+json"): Record<string, string> {
    const base: Record<string, string> = {
      "User-Agent": "BuilderKit-Vetter/1.0 (+https://builderkit.ai)",
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (this.token) {
      base.Authorization = `Bearer ${this.token}`;
    }
    return base;
  }

  private async fetchWithRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const res = await fetch(url, init);
        if (res.status >= 500 && attempt < attempts) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        if (attempt < attempts) {
          await new Promise((r) => setTimeout(r, 500 * attempt));
          continue;
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const res = await this.fetchWithRetry(url, { headers: this.headers() });
    if (!res.ok) {
      const remaining = res.headers.get("x-ratelimit-remaining");
      const rateHint =
        res.status === 403 && remaining === "0"
          ? " (GitHub API rate limit reached; set GITHUB_TOKEN to raise limit to 5,000 req/hr)"
          : "";
      throw new Error(`GitHub API ${res.status} for ${url}${rateHint}`);
    }
    return (await res.json()) as T;
  }

  async getRepoSignals(repo: string): Promise<RepoSignals & { defaultBranch: string }> {
    const cached = this.repoCache.get(repo);
    if (cached) return cached;

    try {
      const data = await this.fetchJson<GitHubRepoResponse>(
        `https://api.github.com/repos/${repo}`
      );
      const spdx =
        data.license?.spdx_id && data.license.spdx_id !== "NOASSERTION"
          ? data.license.spdx_id
          : null;
      const result = {
        stars: data.stargazers_count ?? 0,
        license: spdx,
        last_pushed_at: data.pushed_at ?? null,
        archived: Boolean(data.archived),
        defaultBranch: data.default_branch ?? "main",
      };
      this.repoCache.set(repo, result);
      return result;
    } catch (err) {
      // Graceful fallback if API is rate-limited but raw.githubusercontent.com still works
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("rate limit")) {
        const fallback = {
          stars: 0,
          license: null,
          last_pushed_at: null,
          archived: false,
          defaultBranch: "main",
        };
        this.repoCache.set(repo, fallback);
        return fallback;
      }
      throw err;
    }
  }

  async getTree(repo: string, sha: string): Promise<GitTreeEntry[]> {
    const key = `${repo}@${sha}`;
    const cached = this.treeCache.get(key);
    if (cached) return cached;

    try {
      const data = await this.fetchJson<{ tree?: GitTreeEntry[] }>(
        `https://api.github.com/repos/${repo}/git/trees/${sha}?recursive=1`
      );
      const tree = data.tree ?? [];
      this.treeCache.set(key, tree);
      return tree;
    } catch {
      // Fallback: return empty tree so caller still fetches SKILL.md directly via raw CDN
      this.treeCache.set(key, []);
      return [];
    }
  }

  async fetchRawFile(repo: string, sha: string, filePath: string): Promise<string> {
    const cleanPath = filePath.replace(/^\/+/, "");
    const rawUrl = `https://raw.githubusercontent.com/${repo}/${sha}/${cleanPath}`;
    const rawHeaders: Record<string, string> = {
      "User-Agent": "BuilderKit-Vetter/1.0 (+https://builderkit.ai)",
    };
    if (this.token) {
      rawHeaders.Authorization = `Bearer ${this.token}`;
    }

    const res = await this.fetchWithRetry(rawUrl, { headers: rawHeaders });
    if (!res.ok) {
      throw new Error(`Failed to fetch raw file ${rawUrl}: HTTP ${res.status}`);
    }
    return await res.text();
  }

  async fetchSkillBundle(
    repo: string,
    pinnedSha: string,
    skillDirPath: string,
    skillFilePath: string
  ): Promise<FetchedSkillBundle> {
    const [repoSignals, tree, skillMdContent] = await Promise.all([
      this.getRepoSignals(repo),
      this.getTree(repo, pinnedSha),
      this.fetchRawFile(repo, pinnedSha, skillFilePath),
    ]);

    const normalizedDir =
      skillDirPath === "." ? "" : skillDirPath.replace(/^\/+|\/+$/g, "");
    const prefix = normalizedDir ? `${normalizedDir}/` : "";
    const normalizedSkillFile = skillFilePath.replace(/^\/+/, "");

    const files: ScannedSkillFile[] = [
      {
        relativePath: stripPrefix(normalizedSkillFile, prefix) || "SKILL.md",
        content: skillMdContent,
        sizeBytes: Buffer.byteLength(skillMdContent, "utf8"),
      },
    ];

    const companionEntries = tree
      .filter((entry) => {
        if (entry.type !== "blob") return false;
        if (!entry.path.startsWith(prefix)) return false;
        if (entry.path === normalizedSkillFile) return false;
        if ((entry.size ?? 0) > MAX_COMPANION_BYTES) return false;
        return isScannableTextFile(entry.path);
      })
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, MAX_COMPANION_FILES);

    // Fetch companion files in small parallel batches
    const batchSize = 6;
    for (let i = 0; i < companionEntries.length; i += batchSize) {
      const batch = companionEntries.slice(i, i + batchSize);
      const loaded = await Promise.all(
        batch.map(async (entry) => {
          const content = await this.fetchRawFile(repo, pinnedSha, entry.path);
          return {
            relativePath: stripPrefix(entry.path, prefix),
            content,
            sizeBytes: Buffer.byteLength(content, "utf8"),
          };
        })
      );
      files.push(...loaded);
    }

    return {
      repo,
      pinnedSha,
      skillFilePath: normalizedSkillFile,
      skillMdContent,
      files,
      repoSignals: {
        stars: repoSignals.stars,
        license: repoSignals.license,
        last_pushed_at: repoSignals.last_pushed_at,
        archived: repoSignals.archived,
      },
    };
  }

  async getBranchHeadSha(repo: string, branch: string): Promise<string> {
    const data = await this.fetchJson<{ sha: string }>(
      `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`
    );
    return data.sha;
  }

  async compareCommits(
    repo: string,
    baseSha: string,
    headRef: string
  ): Promise<UpstreamComparison> {
    const headSha = await this.getBranchHeadSha(repo, headRef);
    if (headSha === baseSha) {
      return {
        status: "identical",
        aheadBy: 0,
        behindBy: 0,
        headSha,
        changedFiles: [],
      };
    }

    const data = await this.fetchJson<{
      status: string;
      ahead_by: number;
      behind_by: number;
      files?: Array<{
        filename: string;
        status: string;
        additions: number;
        deletions: number;
        patch?: string;
      }>;
    }>(`https://api.github.com/repos/${repo}/compare/${baseSha}...${headSha}`);

    return {
      status: data.status,
      aheadBy: data.ahead_by,
      behindBy: data.behind_by,
      headSha,
      changedFiles: data.files ?? [],
    };
  }
}

function resolveGitHubToken(): string | null {
  const envToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (envToken && envToken.trim().length > 0) {
    return envToken.trim();
  }
  try {
    const cliToken = execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
    }).trim();
    return cliToken.length > 0 ? cliToken : null;
  } catch {
    return null;
  }
}

function stripPrefix(value: string, prefix: string): string {
  return prefix && value.startsWith(prefix) ? value.slice(prefix.length) : value;
}

function isScannableTextFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (base === "dockerfile" || base === "makefile" || base === "license") {
    return true;
  }
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx === -1) return false;
  return TEXT_EXTENSIONS.has(base.slice(dotIdx));
}
