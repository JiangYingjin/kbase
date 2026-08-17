import fsp from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { CURSOR_ROOT } from "./paths";

export interface PortalItem {
  path: string;
  title: string;
  description: string;
}

export async function listIndexNodes(): Promise<PortalItem[]> {
  const dir = path.join(CURSOR_ROOT, "docs/index");
  const entries = await fsp.readdir(dir).catch(() => []);
  const out: PortalItem[] = [];
  for (const name of entries) {
    if (!name.endsWith("-index.md")) continue;
    const abs = path.join(dir, name);
    try {
      const raw = await fsp.readFile(abs, "utf8");
      const { data, content } = matter(raw);
      const title =
        (typeof data.title === "string" && data.title.trim() ? data.title : "") ||
        content.split("\n").find((l) => l.startsWith("#"))?.replace(/^#+\s*/, "") ||
        name.replace("-index.md", "");
      const description =
        typeof data.description === "string" ? data.description.trim() : "";
      out.push({
        path: `docs/index/${name}`,
        title,
        description,
      });
    } catch {
      /* skip unreadable */
    }
  }
  out.sort((a, b) => a.title.localeCompare(b.title, "zh"));
  return out;
}
