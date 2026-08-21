import path from "node:path";
import fs from "node:fs";
import type { DocType } from "./types";

export interface SourceConfig {
  name: string;
  root: string;
  include: string[];
  includeRootMd?: boolean;
  typePrefixRules?: Record<string, DocType>;
  indexPattern?: string;
  defaultType?: DocType;
  /** 扩展名白名单（不含点，如 ["md","txt"]）；配置后仅索引命中扩展名的文件 */
  extWhitelist?: string[];
}

const CONFIG_PATH =
  process.env.KBASE_SOURCES_CONFIG ??
  path.join(process.cwd(), "config", "sources.json");

let cache: SourceConfig[] | null = null;

export function loadSources(): SourceConfig[] {
  if (cache) return cache;
  const legacyRoot = process.env.CURSOR_ROOT ?? "./content";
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
      name: "cursor",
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
  return loadSources().find((s) => s.name === name);
}

/** "cursor:docs/xxx.md" -> { source: "cursor", relPath: "docs/xxx.md" }；无前缀默认 cursor */
export function parseDocPath(p: string): { source: string; relPath: string } {
  const idx = p.indexOf(":");
  if (idx > 0 && getSource(p.slice(0, idx))) {
    return { source: p.slice(0, idx), relPath: p.slice(idx + 1) };
  }
  return { source: "cursor", relPath: p };
}

export function formatDocPath(source: string, relPath: string): string {
  return `${source}:${relPath}`;
}

export const SKIP_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico",
  ".pdf", ".zip", ".gz", ".tar", ".woff", ".woff2", ".ttf",
  ".mp3", ".mp4", ".wav", ".db", ".sqlite", ".pyc", ".pyo", ".so",
  ".py", ".pyw", ".sh", ".bash", ".zsh", ".ts", ".tsx", ".js", ".jsx",
  ".mjs", ".cjs", ".json", ".yaml", ".yml", ".toml", ".css", ".scss",
  ".less", ".lua", ".ahk", ".ps1", ".bat", ".cmd", ".go", ".rs", ".c",
  ".cpp", ".h", ".hpp", ".java", ".kt", ".sql", ".ipynb", ".lock",
  ".ini", ".cfg", ".conf", ".env.example",
  // Office / 富文档二进制
  ".ppt", ".pptx", ".doc", ".docx", ".xls", ".xlsx", ".odt", ".ods", ".odp",
  // 编译产物 / 二进制
  ".rlib", ".rmeta", ".o", ".a", ".d", ".obj", ".lib", ".node",
  ".wasm", ".dll", ".dylib", ".exe", ".class", ".jar",
  ".whl", ".deb", ".rpm", ".7z", ".xz", ".bz2", ".zst",
  ".bin", ".dat", ".data", ".idx",
  // 模型权重 / 二进制数据
  ".safetensors", ".pt", ".pth", ".onnx", ".gguf", ".model", ".pb", ".tflite",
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
  if (SKIP_EXT.has(ext)) return false;
  if (src.extWhitelist && !src.extWhitelist.includes(ext.slice(1).toLowerCase())) {
    return false;
  }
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
