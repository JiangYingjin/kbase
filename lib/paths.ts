import path from "node:path";
import type { DocType } from "./types";

/**
 * 已废弃（无引用，保留兼容）：从扩展名黑名单升级为白名单，
 * 与 lib/sources.ts 的 ALLOW_EXT 保持一致。请统一使用 lib/sources.ts。
 */
export const AGENTS_ROOT =
  process.env.AGENTS_ROOT ?? process.env.CURSOR_ROOT ?? path.join(process.cwd(), "content");

/** @deprecated 使用 AGENTS_ROOT */
export const CURSOR_ROOT = AGENTS_ROOT;

export const INCLUDE_DIRS = ["docs", "rules", "skills", "scripts"];

/** 全局扩展名白名单（含点）：仅收录 Markdown 系（md/mdc） */
export const ALLOW_EXT = new Set([
  ".md", ".mdc",
]);

export const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function isIncluded(relPath: string): boolean {
  if (path.basename(relPath).startsWith(".")) return false;
  if (relPath.includes("/.")) return false;
  const ext = path.extname(relPath).toLowerCase();
  if (!ALLOW_EXT.has(ext)) return false;
  const top = relPath.split("/")[0];
  if (INCLUDE_DIRS.includes(top)) return true;
  if (path.extname(relPath).toLowerCase() === ".md" && !relPath.includes("/")) return true;
  return false;
}

export function inferType(relPath: string): DocType {
  if (relPath.startsWith("rules/")) return "rule";
  if (relPath.startsWith("skills/")) return "skill";
  if (relPath.startsWith("scripts/")) return "script";
  if (!relPath.includes("/") && relPath.endsWith(".md")) return "root";
  return "doc";
}

export function inferDomain(relPath: string): string {
  const parts = relPath.split("/");
  if (relPath.startsWith("docs/index/")) return "index";
  if (parts.length >= 2) return parts[0] === "docs" ? parts[1] : parts[0];
  return "root";
}

export function isIndexDoc(relPath: string): boolean {
  return /^docs\/index\/.*-index\.md$/.test(relPath);
}
