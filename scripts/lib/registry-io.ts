import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type {
  BuilderKitConfig,
  PillarDefinition,
  SkillEntry,
  StarterKitDefinition,
  WorldDefinition,
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..", "..");

export function loadConfig(): BuilderKitConfig {
  const configPath = path.join(REPO_ROOT, "builderkit.config.json");
  return JSON.parse(fs.readFileSync(configPath, "utf8")) as BuilderKitConfig;
}

export interface TaxonomyData {
  worlds: WorldDefinition[];
  starter_kits: StarterKitDefinition[];
  pillars: PillarDefinition[];
}

export function loadTaxonomy(): TaxonomyData {
  const pillarsPath = path.join(REPO_ROOT, "registry", "pillars.yaml");
  const parsed = YAML.parse(fs.readFileSync(pillarsPath, "utf8")) as TaxonomyData;
  return {
    worlds: [...(parsed.worlds ?? [])].sort((a, b) => a.order - b.order),
    starter_kits: parsed.starter_kits ?? [],
    pillars: [...(parsed.pillars ?? [])].sort((a, b) => a.order - b.order),
  };
}

export function loadPillars(): PillarDefinition[] {
  return loadTaxonomy().pillars;
}

export interface LoadedSkillFile {
  filePath: string;
  relativePath: string;
  entry: SkillEntry;
}

export function listSkillFiles(): string[] {
  const skillsDir = path.join(REPO_ROOT, "registry", "skills");
  if (!fs.existsSync(skillsDir)) return [];

  const results: string[] = [];
  const walk = (dir: string) => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        walk(full);
      } else if (item.isFile() && /\.(?:ya?ml)$/i.test(item.name)) {
        results.push(full);
      }
    }
  };
  walk(skillsDir);
  return results.sort((a, b) => a.localeCompare(b));
}

export function loadAllSkills(): LoadedSkillFile[] {
  const files = listSkillFiles();
  return files.map((filePath) => {
    const raw = fs.readFileSync(filePath, "utf8");
    const entry = YAML.parse(raw) as SkillEntry;
    return {
      filePath,
      relativePath: path.relative(REPO_ROOT, filePath),
      entry,
    };
  });
}

export function saveSkillEntry(filePath: string, entry: SkillEntry): void {
  const serialized = YAML.stringify(entry, {
    lineWidth: 100,
    indent: 2,
    singleQuote: false,
  });
  fs.writeFileSync(filePath, serialized, "utf8");
}

export function createSkillValidator(): (entry: unknown) => {
  valid: boolean;
  errors: string[];
} {
  const schemaPath = path.join(REPO_ROOT, "registry", "schema.json");
  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);

  return (entry: unknown) => {
    const valid = Boolean(validate(entry));
    const errors = (validate.errors ?? []).map(
      (e) => `${e.instancePath || "/"} ${e.message ?? "schema violation"}`
    );
    return { valid, errors };
  };
}
