import path from "node:path";
import fs from "node:fs";
import type { DocType } from "./types";

export interface SourceConfig {
  name: string;
  /** 展示名（可选，默认等于 name） */
  label?: string;
  /** 兼容别名（如旧源名 cursor） */
  aliases?: string[];
  root: string;
  include: string[];
  includeRootMd?: boolean;
  typePrefixRules?: Record<string, DocType>;
  indexPattern?: string;
  defaultType?: DocType;
  /**
   * 「最近更新」时间口径：
   * - `git`（默认）：该文件最后一次 git 提交时间
   * - `stat`：文件系统 mtime
   * - `min`：两者较早者，避免批量 checkout 或整库路径改写把时间刷成当日
   */
  mtimeSource?: "git" | "stat" | "min";
  /** 该源在全局白名单（ALLOW_EXT）之外额外允许的扩展名（不含点，如 ["txt"]） */
  extWhitelist?: string[];
}

const CONFIG_PATH =
  process.env.KBASE_SOURCES_CONFIG ??
  path.join(process.cwd(), "config", "sources.json");

let cache: SourceConfig[] | null = null;

export function loadSources(): SourceConfig[] {
  if (cache) return cache;
  const legacyRoot = process.env.AGENTS_ROOT ?? process.env.CURSOR_ROOT ?? "./content";
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as { sources: SourceConfig[] };
    if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
      cache = parsed.sources;
      return cache;
    }
  } catch {
    /* 配置缺失时回退单源 */
  }
  cache = [
    {
      name: "agents",
      label: "Agents",
      aliases: ["cursor"],
      root: legacyRoot,
      include: ["docs", "rules", "skills", "scripts"],
      includeRootMd: true,
      typePrefixRules: {
        "rules/": "rule",
        "skills/": "skill",
        "scripts/": "script",
      },
      indexPattern: "docs/index/*-index.md",
      defaultType: "doc",
    },
  ];
  return cache;
}

export function getSource(name: string): SourceConfig | undefined {
  return loadSources().find((s) => s.name === name || s.aliases?.includes(name));
}

/** "agents:docs/xxx.md" -> { source: "agents", relPath: "docs/xxx.md" }；兼容旧前缀 cursor；无前缀默认 agents */
export function parseDocPath(p: string): { source: string; relPath: string } {
  const idx = p.indexOf(":");
  if (idx > 0) {
    const src = getSource(p.slice(0, idx));
    if (src) return { source: src.name, relPath: p.slice(idx + 1) };
  }
  return { source: "agents", relPath: p };
}

export function formatDocPath(source: string, relPath: string): string {
  return `${source}:${relPath}`;
}

/** 全局扩展名白名单（含点）：仅收录命中扩展名的文件。当前只收 Markdown 系（md/mdc） */
export const ALLOW_EXT = new Set([
  ".md", ".mdc",
]);

/** 构建产物/依赖目录：命中任意路径段即跳过 */
export const SKIP_DIRS = new Set([
  "node_modules",
  "target",
  "dist",
  "build",
  "out",
  "coverage",
  "vendor",
  "__pycache__",
  "_shots",
]);

export const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function isIncluded(relPath: string, src: SourceConfig): boolean {
  if (path.basename(relPath).startsWith(".")) return false;
  if (relPath.includes("/.")) return false;
  if (relPath.includes("__pycache__")) return false;
  const parts = relPath.split("/");
  for (const p of parts) {
    if (SKIP_DIRS.has(p)) return false;
  }
  const ext = path.extname(relPath).toLowerCase();
  const extAllowed =
    ALLOW_EXT.has(ext) ||
    (src.extWhitelist ? src.extWhitelist.includes(ext.slice(1).toLowerCase()) : false);
  if (!extAllowed) return false;
  const top = relPath.split("/")[0];
  if (src.include.includes(top)) return true;
  if (src.include.includes("*") && !top.startsWith(".")) return true;
  if (src.includeRootMd && path.extname(relPath).toLowerCase() === ".md" && !relPath.includes("/")) {
    return true;
  }
  return false;
}

export function inferType(relPath: string, src: SourceConfig): DocType {
  for (const [prefix, type] of Object.entries(src.typePrefixRules ?? {})) {
    if (relPath.startsWith(prefix)) return type;
  }
  return src.defaultType ?? "doc";
}

export function inferDomain(relPath: string, src: SourceConfig): string {
  const parts = relPath.split("/");
  if (src.indexPattern) {
    const patternDir = src.indexPattern.split("/")[0];
    if (parts[0] === patternDir && parts[1] === "index") return "index";
  }
  if (parts.length >= 2) {
    const firstInclude = src.include[0];
    return firstInclude === "*" ? parts[0] : (parts[0] === firstInclude ? parts[1] : parts[0]);
  }
  return "root";
}

export function isIndexDoc(relPath: string, src: SourceConfig): boolean {
  if (!src.indexPattern) return false;
  const [dir, sub, glob] = src.indexPattern.split("/");
  const re = new RegExp(
    `^${dir}/${sub}/${glob.replace(/\./g, "\\.").replace(/\*/g, "[^/]*")}$`
  );
  return re.test(relPath);
}
