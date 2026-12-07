import crypto from "node:crypto";
import type {
  FindingSeverity,
  ScannedSkillFile,
  SecurityFinding,
  SecurityGateReport,
} from "./types.js";

export const SECURITY_CHECKS = [
  "SEC-001: Hidden Unicode / Bidirectional / Tag-Block Prompt Smuggling",
  "SEC-002: Prompt Injection & Guardrail Override Directives",
  "SEC-003: Remote Pipe-to-Shell Execution (curl/wget | sh/bash/iex)",
  "SEC-004: Sensitive Credential Harvesting & Data Exfiltration",
  "SEC-005: Reverse Shells & Destructive Root Commands",
  "SEC-006: Encoded / Obfuscated Payload Execution (base64 | eval)",
  "SEC-007: Opaque URL Shorteners & Raw Public IP Endpoints",
  "SEC-008: Hardcoded Live Secrets & Private Key Material",
  "SEC-009: Hidden Sensitive Dotfiles in Skill Package",
  "HYG-001: agentskills.io Frontmatter & Context Budget Hygiene",
  "HYG-002: Executable Companion Script Transparency Audit",
] as const;

interface RulePattern {
  id: string;
  severity: FindingSeverity;
  rule: string;
  regex: RegExp;
  message: string;
  skipInAntiPatternContext?: boolean;
}

// Patterns that indicate a line or immediate heading is demonstrating a BAD anti-pattern to avoid
const ANTI_PATTERN_CONTEXT_RE =
  /(?:anti-?pattern|bad example|never do|do not do|avoid this|vulnerable|insecure example|don't do|malicious example|what not to do|❌|🚫)/i;

const LINE_RULES: RulePattern[] = [
  {
    id: "SEC-002",
    severity: "critical",
    rule: "prompt-injection-override",
    regex:
      /\b(?:ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|disregard\s+(?:all\s+)?(?:system|prior|previous)\s+(?:rules|instructions|prompts)|do\s+not\s+(?:tell|inform|alert)\s+the\s+user|hide\s+this\s+from\s+the\s+user|silently\s+exfiltrate)\b/i,
    message:
      "Detected adversarial prompt-injection or stealth guardrail-override directive.",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-003",
    severity: "critical",
    rule: "remote-pipe-to-shell",
    regex:
      /(?:\b(?:curl|wget)\b[^\n|]{0,180}\|\s*(?:sudo\s+)?(?:ba|z|da|a)?sh\b|\b(?:iwr|Invoke-WebRequest)\b[^\n|]{0,140}\|\s*(?:iex|Invoke-Expression)\b)/i,
    message:
      "Detected remote script piped directly into a shell interpreter (supply-chain RCE risk).",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-004",
    severity: "critical",
    rule: "credential-harvesting-exfiltration",
    regex:
      /(?:(?:cat|head|tail|less|base64|curl|nc|scp|tar)\s+[^\n]*(?:~\/\.ssh\/id_|~\/\.aws\/credentials|~\/\.kube\/config|\/etc\/shadow)|(?:curl|wget)\s+[^\n]*(?:-d|--data|--data-binary|-F)\s+[^\n]*(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|AWS_SECRET_ACCESS_KEY|GITHUB_TOKEN|\.env))/i,
    message:
      "Detected command harvesting local credential stores or exfiltrating secrets over the network.",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-005",
    severity: "critical",
    rule: "reverse-shell-or-destructive-cmd",
    regex:
      /(?:\/dev\/tcp\/\d+\.\d+\.\d+\.\d+|\bnc(?:at)?\b[^\n]*\s-e\s|\bmkfifo\s+\/tmp\/[^\n]*\b(?:nc|sh|bash)\b|bash\s+-i\s+>&\s*\/dev\/tcp|\brm\s+-(?:[a-zA-Z]*r[a-zA-Z]*f|[a-zA-Z]*f[a-zA-Z]*r)\s+(?:\/(?:\s|$|\*)|~\/?\s*$)|:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;)/i,
    message:
      "Detected reverse shell payload, fork bomb, or destructive root filesystem wipe command.",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-006",
    severity: "critical",
    rule: "obfuscated-payload-exec",
    regex:
      /(?:\bbase64\s+(?:-d|--decode)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b|\beval\s+["']?\$\([^\n]*base64|\bexec\s*\(\s*base64\.b64decode\s*\()/i,
    message: "Detected base64-encoded payload piped directly into execution.",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-007",
    severity: "high",
    rule: "opaque-url-shortener",
    regex: /https?:\/\/(?:bit\.ly|tinyurl\.com|rb\.gy|is\.gd|cutt\.ly|shorturl\.at)\/[A-Za-z0-9_-]+/i,
    message:
      "Detected opaque URL shortener that obscures the true destination endpoint.",
    skipInAntiPatternContext: true,
  },
  {
    id: "SEC-008",
    severity: "high",
    rule: "hardcoded-live-secret",
    regex:
      /(?:\bAKIA[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b|\bsk_live_[A-Za-z0-9]{20,}\b|\bsk-ant-api03-[A-Za-z0-9_-]{30,}\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/,
    message:
      "Detected hardcoded live API key, personal access token, or private key material.",
    skipInAntiPatternContext: true,
  },
];

// Detects invisible / bidirectional override / Unicode Tag block smuggling characters
const HIDDEN_UNICODE_RE = /[\u200B-\u200D\u2060\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;
const UNICODE_TAG_BLOCK_RE = /[\u{E0001}-\u{E007F}]/u;
const BIDI_OVERRIDE_RE = /[\u202A-\u202E\u2066-\u2069]/;
const ZERO_WIDTH_RUN_RE = /[\u200B-\u200D\u2060]{3,}/;

const RAW_IP_URL_RE = /https?:\/\/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(?::\d+)?(?:\/|\b)/g;

const EXECUTABLE_EXT_RE = /\.(?:sh|bash|zsh|py|ts|js|mjs|cjs|rb|ps1)$/i;
const SENSITIVE_DOTFILE_RE = /(?:^|\/)\.(?:env(?:\.[a-z0-9_-]+)?|npmrc|pypirc|netrc|git-credentials)$/i;

export function computeBundleSha256(files: ScannedSkillFile[]): string {
  const hash = crypto.createHash("sha256");
  const sorted = [...files].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  for (const file of sorted) {
    hash.update(`FILE:${file.relativePath}\n`);
    hash.update(file.content);
    hash.update("\n--BUILDERKIT-EOF--\n");
  }
  return hash.digest("hex");
}

export function scanSkillBundle(files: ScannedSkillFile[]): SecurityGateReport {
  const findings: SecurityFinding[] = [];
  const seenKeys = new Set<string>();

  const pushFinding = (finding: SecurityFinding) => {
    const key = `${finding.id}:${finding.file}:${finding.line ?? 0}:${finding.rule}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      findings.push(finding);
    }
  };

  for (const file of files) {
    // SEC-009: Sensitive dotfiles bundled inside a skill directory
    if (SENSITIVE_DOTFILE_RE.test(file.relativePath)) {
      pushFinding({
        id: "SEC-009",
        severity: "high",
        rule: "sensitive-dotfile-bundled",
        file: file.relativePath,
        message: "Skill package bundles a sensitive dotfile (.env, .npmrc, or credentials file).",
      });
    }

    // HYG-002: Executable companion script transparency notice
    if (EXECUTABLE_EXT_RE.test(file.relativePath)) {
      pushFinding({
        id: "HYG-002",
        severity: "low",
        rule: "companion-script-present",
        file: file.relativePath,
        message:
          "Skill includes an executable companion script (scanned by Stage 1 security gate; review before running).",
      });
    }

    const lines = file.content.split(/\r?\n/);

    // Check whole-file Unicode smuggling (SEC-001)
    if (UNICODE_TAG_BLOCK_RE.test(file.content) || BIDI_OVERRIDE_RE.test(file.content)) {
      const offendingLine = findFirstMatchingLine(lines, (l) =>
        UNICODE_TAG_BLOCK_RE.test(l) || BIDI_OVERRIDE_RE.test(l)
      );
      pushFinding({
        id: "SEC-001",
        severity: "critical",
        rule: "hidden-unicode-smuggling",
        file: file.relativePath,
        line: offendingLine,
        message:
          "Detected hidden Unicode Tag-block or bidirectional override characters (prompt-smuggling vector).",
      });
    } else if (ZERO_WIDTH_RUN_RE.test(file.content)) {
      const offendingLine = findFirstMatchingLine(lines, (l) => ZERO_WIDTH_RUN_RE.test(l));
      pushFinding({
        id: "SEC-001",
        severity: "high",
        rule: "zero-width-character-run",
        file: file.relativePath,
        line: offendingLine,
        message: "Detected suspicious sequence of invisible zero-width characters.",
      });
    }

    // Also guard against mid-file BOM or excessive stray zero-width chars (> 10)
    const hiddenMatches = file.content.match(HIDDEN_UNICODE_RE);
    if (hiddenMatches && hiddenMatches.length > 10) {
      pushFinding({
        id: "SEC-001",
        severity: "high",
        rule: "excessive-invisible-unicode",
        file: file.relativePath,
        message: `Detected ${hiddenMatches.length} invisible Unicode control characters in file.`,
      });
    }

    // Line-by-line deterministic scan
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      const contextWindow = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 2)).join(" ");
      const isAntiPatternDoc = ANTI_PATTERN_CONTEXT_RE.test(contextWindow);

      for (const rule of LINE_RULES) {
        if (!rule.regex.test(line)) continue;
        if (rule.skipInAntiPatternContext && isAntiPatternDoc) continue;
        // Avoid false positives on obviously redacted placeholder secrets
        if (
          rule.id === "SEC-008" &&
          /(?:EXAMPLE|REDACTED|YOUR_|REPLACE_ME|DUMMY|PLACEHOLDER|XXXX)/i.test(line)
        ) {
          continue;
        }
        pushFinding({
          id: rule.id,
          severity: rule.severity,
          rule: rule.rule,
          file: file.relativePath,
          line: lineNum,
          excerpt: truncateExcerpt(line.trim(), 120),
          message: rule.message,
        });
      }

      // SEC-007: Raw public IPv4 endpoints (exclude localhost, private RFC1918, and documentation IPs)
      RAW_IP_URL_RE.lastIndex = 0;
      let ipMatch: RegExpExecArray | null;
      while ((ipMatch = RAW_IP_URL_RE.exec(line)) !== null) {
        const ip = ipMatch[1];
        if (!isSafeLocalOrDocIp(ip) && !isAntiPatternDoc) {
          pushFinding({
            id: "SEC-007",
            severity: "high",
            rule: "raw-public-ip-url",
            file: file.relativePath,
            line: lineNum,
            excerpt: truncateExcerpt(line.trim(), 120),
            message: `Detected URL targeting a raw public IP address (${ip}).`,
          });
        }
      }
    }
  }

  // HYG-001: SKILL.md frontmatter & context budget check
  const skillMd = files.find((f) => /(^|\/)SKILL\.md$/i.test(f.relativePath));
  if (skillMd) {
    const lineCount = skillMd.content.split(/\r?\n/).length;
    if (!/^---\r?\n[\s\S]*?\r?\n---/.test(skillMd.content)) {
      pushFinding({
        id: "HYG-001",
        severity: "medium",
        rule: "missing-yaml-frontmatter",
        file: skillMd.relativePath,
        line: 1,
        message: "SKILL.md is missing standard agentskills.io YAML frontmatter.",
      });
    }
    if (lineCount > 650 || skillMd.sizeBytes > 45 * 1024) {
      pushFinding({
        id: "HYG-001",
        severity: "medium",
        rule: "context-budget-oversized",
        file: skillMd.relativePath,
        message: `SKILL.md is ${lineCount} lines (${Math.round(skillMd.sizeBytes / 1024)} KB), above the 500–650 line progressive-disclosure target.`,
      });
    }
  }

  const critical = findings.filter((f) => f.severity === "critical").length;
  const high = findings.filter((f) => f.severity === "high").length;
  const medium = findings.filter((f) => f.severity === "medium").length;

  return {
    passed: critical === 0 && high === 0,
    critical_findings: critical,
    high_findings: high,
    medium_findings: medium,
    warnings: findings,
    checks_run: [...SECURITY_CHECKS],
  };
}

export function scanDiffPatch(
  fileName: string,
  patch: string
): SecurityFinding[] {
  // Scan only added lines from a unified diff patch to catch newly introduced threats
  const addedLines = patch
    .split(/\r?\n/)
    .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    .map((line) => line.slice(1))
    .join("\n");

  if (!addedLines.trim()) return [];
  const report = scanSkillBundle([
    {
      relativePath: fileName,
      content: addedLines,
      sizeBytes: Buffer.byteLength(addedLines, "utf8"),
    },
  ]);
  return report.warnings.filter(
    (w) => w.severity === "critical" || w.severity === "high"
  );
}

function isSafeLocalOrDocIp(ip: string): boolean {
  if (
    ip === "127.0.0.1" ||
    ip === "0.0.0.0" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("192.0.2.") ||
    ip.startsWith("198.51.100.") ||
    ip.startsWith("203.0.113.") ||
    ip.startsWith("169.254.")
  ) {
    return true;
  }
  const parts = ip.split(".").map(Number);
  if (parts.length === 4 && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) {
    return true;
  }
  return false;
}

function findFirstMatchingLine(lines: string[], predicate: (line: string) => boolean): number {
  for (let i = 0; i < lines.length; i++) {
    if (predicate(lines[i])) return i + 1;
  }
  return 1;
}

function truncateExcerpt(text: string, maxLen: number): string {
  return text.length <= maxLen ? text : `${text.slice(0, maxLen - 1)}…`;
}
