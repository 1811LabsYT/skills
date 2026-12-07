import YAML from "yaml";
import type {
  AuthorType,
  RepoSignals,
  ScannedSkillFile,
  ScoreBreakdown,
  ScoreGrade,
  ScoreReport,
  SecurityGateReport,
} from "./types.js";

export interface ScoringInput {
  skillMdContent: string;
  files: ScannedSkillFile[];
  securityGate: SecurityGateReport;
  pinnedSha: string;
  authorType: AuthorType;
  declaredLicense: string;
  repoSignals: RepoSignals;
}

interface ParsedFrontmatter {
  hasFrontmatter: boolean;
  name?: string;
  description?: string;
  license?: string;
  body: string;
}

export function parseSkillFrontmatter(content: string): ParsedFrontmatter {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { hasFrontmatter: false, body: content };
  }
  try {
    const parsed = YAML.parse(match[1]) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") {
      return { hasFrontmatter: true, body: match[2] };
    }
    return {
      hasFrontmatter: true,
      name: typeof parsed.name === "string" ? parsed.name.trim() : undefined,
      description:
        typeof parsed.description === "string" ? parsed.description.trim() : undefined,
      license: typeof parsed.license === "string" ? parsed.license.trim() : undefined,
      body: match[2],
    };
  } catch {
    return { hasFrontmatter: true, body: match[2] };
  }
}

/**
 * BuilderKit Rubric v2.0 (100 Points, Anti-Inflation Calibration)
 *
 * Mandatory entry gates (Stage 1 Security, <180d Active Maintenance, SHA Pinning)
 * are enforced as Pass/Fail gates rather than awarding participation trophies.
 *
 * Dimensions:
 * 1. Spec & Scope Precision (0-15)
 * 2. Instructional Depth, Examples & Proof (0-35)
 * 3. Context Economy & Modular Architecture (0-20)
 * 4. Safety & Supply-Chain Hygiene (0-10)
 * 5. Recency, Activity & Provenance Trust (0-20)
 */
export function calculateGoldScore(input: ScoringInput): ScoreReport {
  const signals: string[] = [];
  const fm = parseSkillFrontmatter(input.skillMdContent);
  const body = fm.body;
  const lines = input.skillMdContent.split(/\r?\n/);
  const lineCount = lines.length;
  const byteSize = Buffer.byteLength(input.skillMdContent, "utf8");
  const headingMatches = body.match(/^#{1,3}\s+.+/gm) ?? [];

  // Combine SKILL.md + companion markdown/text docs for progressive-disclosure depth checks
  const companionDocs = input.files.filter(
    (f) => f.relativePath !== "SKILL.md" && /\.(?:md|mdx|txt)$/i.test(f.relativePath)
  );
  const fullBundleBody = [body, ...companionDocs.map((f) => f.content)].join("\n\n");

  // ---------------------------------------------------------------------------
  // 1. Spec & Scope Precision (0-15 pts)
  // ---------------------------------------------------------------------------
  let specConformance = 0;
  if (fm.hasFrontmatter && fm.name && /^[a-z0-9][a-z0-9-_]{1,63}$/i.test(fm.name)) {
    specConformance += 3;
    signals.push(`Spec: Valid agentskills.io YAML frontmatter & name '${fm.name}' (+3)`);
  } else if (fm.hasFrontmatter) {
    specConformance += 1;
  }

  if (fm.description) {
    const hasTriggerPhrase =
      /\b(?:use when|when asked|use this skill|use for|trigger|activate|whenever|when the user|when building|when working)\b/i.test(
        fm.description
      );
    if (fm.description.length >= 80 && hasTriggerPhrase) {
      specConformance += 5;
      signals.push("Spec: Rich trigger-oriented frontmatter description (+5)");
    } else if (fm.description.length >= 50) {
      specConformance += 3;
      signals.push("Spec: Clear frontmatter summary (+3)");
    } else if (fm.description.length >= 20) {
      specConformance += 1;
    }
  }

  const hasNegativeScope =
    /\b(?:when not to use|do not use (?:this|for|when)|don't use (?:this|for|when)|out of scope|skip (?:this|when)|not intended for|not for|instead use|non-goals)\b/i.test(
      fullBundleBody + "\n" + (fm.description ?? "")
    );
  if (hasNegativeScope) {
    specConformance += 4;
    signals.push("Spec: Explicit negative scope / non-trigger boundaries (+4)");
  }

  if (headingMatches.length >= 4) {
    specConformance += 3;
    signals.push(`Spec: Well-structured Markdown hierarchy (${headingMatches.length} headings) (+3)`);
  } else if (headingMatches.length >= 2) {
    specConformance += 2;
  }

  // ---------------------------------------------------------------------------
  // 2. Instructional Depth, Examples & Verification Proof (0-35 pts)
  // ---------------------------------------------------------------------------
  let instructionalClarity = 0;

  const numberedSteps = fullBundleBody.match(/^\s*\d+\.\s+.+/gm) ?? [];
  const hasDecisionTree =
    /\b(?:decision tree|workflow|step \d|phase \d|checklist|playbook|pipeline|stage \d|procedure|process)\b/i.test(
      fullBundleBody
    );
  if (numberedSteps.length >= 5 && hasDecisionTree) {
    instructionalClarity += 7;
    signals.push("Depth: Concrete multi-step workflow & decision structure (+7)");
  } else if (numberedSteps.length >= 3 || (hasDecisionTree && headingMatches.length >= 4)) {
    instructionalClarity += 5;
    signals.push("Depth: Structured workflow & task guidance (+5)");
  } else if (numberedSteps.length >= 1 || headingMatches.length >= 3) {
    instructionalClarity += 3;
  }

  const fencedWithLang = fullBundleBody.match(/```[a-z0-9_+-]+[\s\S]*?```/gi) ?? [];
  const allCodeBlocks = fullBundleBody.match(/```[\s\S]*?```/g) ?? [];
  const inlineCommands = fullBundleBody.match(/`[^`\n]{4,}`/g) ?? [];
  const exampleSections =
    fullBundleBody.match(
      /(?:^#{1,4}\s+.*(?:example|template|prompt|sample|output|rubric|before|after)|^\*\*(?:example|good|bad|template|output)\b)/gim
    ) ?? [];
  const hasTables = /^\|.+\|\s*\r?\n\|[\s:|-]+\|/m.test(fullBundleBody);

  if (
    fencedWithLang.length >= 3 ||
    (allCodeBlocks.length >= 3 && inlineCommands.length >= 8) ||
    (allCodeBlocks.length >= 1 && exampleSections.length >= 3) ||
    (exampleSections.length >= 4 && hasTables)
  ) {
    instructionalClarity += 8;
    signals.push(
      allCodeBlocks.length >= 2
        ? `Depth: Rich executable examples (${allCodeBlocks.length} blocks) (+8)`
        : `Depth: Rich structured examples & templates (${exampleSections.length} sections) (+8)`
    );
  } else if (
    allCodeBlocks.length >= 2 ||
    (allCodeBlocks.length >= 1 && inlineCommands.length >= 6) ||
    exampleSections.length >= 2 ||
    (hasTables && inlineCommands.length >= 4)
  ) {
    instructionalClarity += 5;
    signals.push(
      allCodeBlocks.length >= 1
        ? `Depth: Concrete examples (${allCodeBlocks.length} ${allCodeBlocks.length === 1 ? "block" : "blocks"}) (+5)`
        : "Depth: Concrete domain templates & examples (+5)"
    );
  } else if (allCodeBlocks.length === 1 || inlineCommands.length >= 4 || exampleSections.length >= 1) {
    instructionalClarity += 3;
  } else if (inlineCommands.length >= 1) {
    instructionalClarity += 1;
  }

  const verificationHits =
    fullBundleBody.match(
      /\b(?:verify|verification|validate|assert|expected output|confirm that|check that|exit criteria|before finishing|run tests|pass\/fail|smoke test|lint|typecheck|quality check|review checklist)\b/gi
    ) ?? [];
  if (verificationHits.length >= 3) {
    instructionalClarity += 6;
    signals.push("Depth: Explicit verification & exit criteria (+6)");
  } else if (verificationHits.length >= 1) {
    instructionalClarity += 3;
    signals.push("Depth: Includes validation step (+3)");
  }

  const guardrailHits =
    fullBundleBody.match(
      /\b(?:never|do not|don't|avoid|anti-?pattern|pitfall|common mistake|guardrail|must not|caveat|gotcha|failure mode|warning)\b/gi
    ) ?? [];
  if (guardrailHits.length >= 4) {
    instructionalClarity += 6;
    signals.push("Depth: Strong anti-patterns, pitfalls & guardrails (+6)");
  } else if (guardrailHits.length >= 2) {
    instructionalClarity += 4;
    signals.push("Depth: Includes guardrails & cautions (+4)");
  } else if (guardrailHits.length === 1) {
    instructionalClarity += 2;
  }

  const hasEvalOrAssets = input.files.some((f) =>
    /(?:^|\/)(?:evals?|tests?|scripts?|templates?|examples?|schemas?|assets?|fixtures?|rules?|references?|prompts?)\//i.test(
      f.relativePath
    )
  );
  const hasRichRefDocs = input.files.filter((f) => /\.md$/i.test(f.relativePath)).length >= 2;
  if (hasEvalOrAssets && (hasRichRefDocs || hasTables)) {
    instructionalClarity += 8;
    signals.push("Depth: Bundles runnable scripts, templates, or reference assets (+8)");
  } else if (hasEvalOrAssets || hasRichRefDocs) {
    instructionalClarity += 5;
    signals.push("Depth: Includes companion reference or template assets (+5)");
  } else if (hasTables) {
    instructionalClarity += 3;
    signals.push("Depth: Uses structured decision/comparison tables (+3)");
  }

  // ---------------------------------------------------------------------------
  // 3. Context Economy & Modular Architecture (0-20 pts)
  // ---------------------------------------------------------------------------
  let progressiveDisclosure = 0;

  if (
    (lineCount >= 60 && lineCount <= 280) ||
    (lineCount >= 18 && lineCount < 60 && byteSize >= 2400 && byteSize <= 18000)
  ) {
    progressiveDisclosure += 8;
    signals.push(`Context: Optimal SKILL.md token budget (${lineCount} lines) (+8)`);
  } else if (lineCount > 280 && lineCount <= 440) {
    progressiveDisclosure += 6;
    signals.push(`Context: Moderate SKILL.md budget (${lineCount} lines) (+6)`);
  } else if (lineCount > 440 && lineCount <= 620) {
    progressiveDisclosure += 4;
    signals.push(`Context: Heavy SKILL.md budget (${lineCount} lines) (+4)`);
  } else if ((lineCount >= 30 && lineCount < 60) || (byteSize >= 1400 && byteSize < 2400)) {
    progressiveDisclosure += 5;
    signals.push(`Context: Compact SKILL.md (${lineCount} lines) (+5)`);
  } else {
    progressiveDisclosure += 2;
  }

  const companionCount = Math.max(0, input.files.length - 1);
  if (companionCount >= 4) {
    progressiveDisclosure += 7;
    signals.push(`Context: Deep modular disclosure (${companionCount} companion files) (+7)`);
  } else if (companionCount >= 2) {
    progressiveDisclosure += 5;
    signals.push(`Context: Modular disclosure (${companionCount} companion files) (+5)`);
  } else if (companionCount === 1) {
    progressiveDisclosure += 4;
    signals.push("Context: Splits supplemental material into companion file (+4)");
  } else if (lineCount <= 260) {
    progressiveDisclosure += 3;
    signals.push("Context: Lean self-contained single-file skill (+3)");
  } else {
    progressiveDisclosure += 1;
  }

  const hasBullets = /^\s*[-*]\s+/m.test(body);
  if (hasTables && hasBullets) {
    progressiveDisclosure += 5;
    signals.push("Context: High scannability (tables + structured lists) (+5)");
  } else if (hasBullets) {
    progressiveDisclosure += 3;
  } else if (hasTables) {
    progressiveDisclosure += 3;
  }

  // ---------------------------------------------------------------------------
  // 4. Safety & Supply-Chain Hygiene (0-10 pts, Stage 1 is a mandatory gate)
  // ---------------------------------------------------------------------------
  let safetyHygiene = 0;
  if (input.securityGate.passed) {
    safetyHygiene += 4;
    signals.push("Safety: Passed Stage 1 deterministic security hard gate (+4)");
  }
  if (input.securityGate.medium_findings === 0) {
    safetyHygiene += 3;
    signals.push("Safety: Zero medium-severity hygiene findings (+3)");
  } else if (input.securityGate.medium_findings <= 2) {
    safetyHygiene += 1;
  }
  const hasLowScriptWarning = input.securityGate.warnings.some(
    (w) => w.rule === "companion-script-present"
  );
  if (/^[a-f0-9]{40}$/.test(input.pinnedSha)) {
    safetyHygiene += hasLowScriptWarning ? 2 : 3;
    signals.push(
      hasLowScriptWarning
        ? "Safety: SHA-pinned with clean static-scanned companion scripts (+2)"
        : "Safety: SHA-pinned declarative skill with zero executable scripts (+3)"
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Recency, Activity & Provenance Trust (0-20 pts)
  // ---------------------------------------------------------------------------
  let provenanceMaintenance = 0;

  // Recency & update cadence (0-9 pts)
  if (!input.repoSignals.archived) {
    const daysSincePush = getDaysSinceIso(input.repoSignals.last_pushed_at);
    if (daysSincePush !== null && daysSincePush <= 14) {
      provenanceMaintenance += 9;
      signals.push(`Activity: Updated within 14 days (${daysSincePush}d ago) (+9)`);
    } else if (daysSincePush !== null && daysSincePush <= 30) {
      provenanceMaintenance += 7;
      signals.push(`Activity: Updated within 30 days (${daysSincePush}d ago) (+7)`);
    } else if (daysSincePush !== null && daysSincePush <= 60) {
      provenanceMaintenance += 5;
      signals.push(`Activity: Updated within 60 days (${daysSincePush}d ago) (+5)`);
    } else if (daysSincePush !== null && daysSincePush <= 90) {
      provenanceMaintenance += 3;
      signals.push(`Activity: Updated within 90 days (${daysSincePush}d ago) (+3)`);
    } else if (daysSincePush !== null && daysSincePush <= 180) {
      provenanceMaintenance += 1;
      signals.push(`Activity: Updated within 180 days (${daysSincePush}d ago) (+1)`);
    }
  }

  // Community adoption: stricter log-scaled stars (0-7 pts)
  const stars = input.repoSignals.stars;
  if (stars >= 10000) {
    provenanceMaintenance += 7;
    signals.push(`Adoption: Flagship ecosystem adoption (${stars.toLocaleString()} stars) (+7)`);
  } else if (stars >= 2500) {
    provenanceMaintenance += 6;
    signals.push(`Adoption: Strong ecosystem adoption (${stars.toLocaleString()} stars) (+6)`);
  } else if (stars >= 500) {
    provenanceMaintenance += 5;
    signals.push(`Adoption: Established adoption (${stars.toLocaleString()} stars) (+5)`);
  } else if (stars >= 150) {
    provenanceMaintenance += 4;
    signals.push(`Adoption: Proven community adoption (${stars.toLocaleString()} stars) (+4)`);
  } else if (stars >= 50) {
    provenanceMaintenance += 3;
    signals.push(`Adoption: Growing adoption (${stars.toLocaleString()} stars) (+3)`);
  } else if (stars >= 15) {
    provenanceMaintenance += 2;
    signals.push(`Adoption: Early adoption (${stars.toLocaleString()} stars) (+2)`);
  } else {
    provenanceMaintenance += 1;
  }

  // Open-source license & provenance transparency (0-4 pts)
  const effectiveLicense = input.repoSignals.license || fm.license || input.declaredLicense;
  if (
    effectiveLicense &&
    effectiveLicense.toUpperCase() !== "NONE" &&
    effectiveLicense.toUpperCase() !== "UNKNOWN"
  ) {
    provenanceMaintenance += 2;
    signals.push(`Provenance: Open-source license (${effectiveLicense}) (+2)`);
  }
  if (input.authorType === "official" || stars >= 100 || companionCount >= 2) {
    provenanceMaintenance += 2;
    signals.push("Provenance: Established maintainer or structured multi-file package (+2)");
  } else {
    provenanceMaintenance += 1;
  }

  const breakdown: ScoreBreakdown = {
    spec_conformance: clamp(specConformance, 0, 15),
    instructional_clarity: clamp(instructionalClarity, 0, 35),
    progressive_disclosure: clamp(progressiveDisclosure, 0, 20),
    safety_hygiene: clamp(safetyHygiene, 0, 10),
    provenance_maintenance: clamp(provenanceMaintenance, 0, 20),
  };

  const total =
    breakdown.spec_conformance +
    breakdown.instructional_clarity +
    breakdown.progressive_disclosure +
    breakdown.safety_hygiene +
    breakdown.provenance_maintenance;

  const grade = computeGrade(total, input.securityGate.passed);

  return {
    total,
    grade,
    breakdown,
    signals,
  };
}

export function computeGrade(total: number, securityPassed: boolean): ScoreGrade {
  if (!securityPassed) return "F";
  if (total >= 94) return "S";
  if (total >= 87) return "A+";
  if (total >= 78) return "A";
  if (total >= 65) return "B";
  if (total >= 55) return "C";
  return "F";
}

function getDaysSinceIso(iso: string | null): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
