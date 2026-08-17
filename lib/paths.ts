import path from "node:path";
import type { DocType } from "./types";

export const CURSOR_ROOT = process.env.CURSOR_ROOT ?? "./content";

export const INCLUDE_DIRS = ["docs", "rules", "skills", "scripts"];

export const SKIP_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico",
  ".pdf", ".zip", ".gz", ".tar", ".woff", ".woff2", ".ttf",
  ".mp3", ".mp4", ".wav", ".db", ".sqlite",
]);

export const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function isIncluded(relPath: string): boolean {
  if (path.basename(relPath).startsWith(".")) return false;
  if (relPath.includes("/.")) return false;
  const ext = path.extname(relPath).toLowerCase();
  if (SKIP_EXT.has(ext)) return false;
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
