export type WorldId =
  | "build-engineering"
  | "creator-studio"
  | "design-visual"
  | "growth-sales"
  | "research-data-finance"
  | "office-productivity"
  | "business-legal-education";

export type PillarId =
  | "frontend-fullstack"
  | "backend-data-ai"
  | "agent-plugins-extensions"
  | "testing-qa"
  | "security-hardening"
  | "infra-observability"
  | "video-audio-production"
  | "content-writing-social"
  | "brand-ui-design"
  | "visual-assets-diagrams"
  | "launch-seo-distribution"
  | "sales-outreach-retention"
  | "research-synthesis"
  | "data-finance-analytics"
  | "office-documents"
  | "knowledge-meetings-ops"
  | "business-legal-hiring"
  | "education-learning";

export type LifecycleStage = "create" | "launch" | "harden" | "scale";

export type AgentClient =
  | "claude-code"
  | "cursor"
  | "codex"
  | "windsurf"
  | "antigravity"
  | "copilot";

export type AuthorType = "official" | "verified-community" | "independent";
export type VettingStatus = "gold" | "verified" | "flagged" | "rejected";
export type FindingSeverity = "critical" | "high" | "medium" | "low";
export type ScoreGrade = "S" | "A+" | "A" | "B" | "C" | "F";

export interface BuilderKitConfig {
  brand: string;
  tagline: string;
  domain: string;
  repository: string;
  defaultBranch: string;
  metaSkillPath: string;
  metaSkillName: string;
  specUrl: string;
  vetting: {
    scannerVersion: string;
    minVerifiedScore: number;
    minGoldScore: number;
    maxRepoAgeDays?: number;
    llmAuditEnabled: boolean;
  };
}

export interface WorldDefinition {
  id: WorldId;
  name: string;
  short_name: string;
  order: number;
  tagline: string;
  icon: string;
}

export interface StarterKitDefinition {
  id: string;
  name: string;
  persona: string;
  tagline: string;
  world_ids: WorldId[];
  featured_slugs: string[];
}

export interface PillarDefinition {
  id: PillarId;
  world: WorldId;
  name: string;
  short_name: string;
  order: number;
  lifecycle_stage: LifecycleStage;
  tagline: string;
  description: string;
  icon: string;
  subcategories: string[];
}

export interface SkillSource {
  repo: string;
  ref: string;
  path: string;
  skill_file: string;
  pinned_sha: string;
  license: string;
  author: string;
  author_type: AuthorType;
}

export interface SkillInstall {
  npx_skills: string;
  manual_url: string;
}

export interface SecurityFinding {
  id: string;
  severity: FindingSeverity;
  rule: string;
  file: string;
  line?: number;
  excerpt?: string;
  message: string;
}

export interface SecurityGateReport {
  passed: boolean;
  critical_findings: number;
  high_findings: number;
  medium_findings: number;
  warnings: SecurityFinding[];
  checks_run: string[];
}

export interface ScoreBreakdown {
  spec_conformance: number;
  instructional_clarity: number;
  progressive_disclosure: number;
  safety_hygiene: number;
  provenance_maintenance: number;
}

export interface ScoreReport {
  total: number;
  grade: ScoreGrade;
  breakdown: ScoreBreakdown;
  signals: string[];
}

export interface RepoSignals {
  stars: number;
  license: string | null;
  last_pushed_at: string | null;
  archived: boolean;
}

export interface LlmAuditReport {
  enabled: boolean;
  status: "disabled" | "passed" | "failed";
  note: string;
}

export interface VettingReport {
  status: VettingStatus;
  vetted_at: string;
  scanner_version: string;
  content_sha256: string;
  files_scanned: number;
  skill_md_lines: number;
  skill_md_bytes: number;
  security_gate: SecurityGateReport;
  score: ScoreReport;
  repo_signals: RepoSignals;
  llm_audit: LlmAuditReport;
}

export interface SkillEntry {
  slug: string;
  name: string;
  pillar: PillarId;
  subcategory: string;
  lifecycle_stage: LifecycleStage;
  summary: string;
  why_gold: string;
  best_for: string;
  tags: string[];
  agent_compatibility: AgentClient[];
  source: SkillSource;
  install: SkillInstall;
  vetting?: VettingReport;
}

export interface ScannedSkillFile {
  relativePath: string;
  content: string;
  sizeBytes: number;
}

export interface FetchedSkillBundle {
  repo: string;
  pinnedSha: string;
  skillFilePath: string;
  skillMdContent: string;
  files: ScannedSkillFile[];
  repoSignals: RepoSignals;
}
