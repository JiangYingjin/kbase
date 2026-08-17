import fsp from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { loadSources } from "./sources";

export interface PortalItem {
  path: string;
  title: string;
  description: string;
  source: string;
}

export async function listIndexNodes(): Promise<PortalItem[]> {
  const out: PortalItem[] = [];
  for (const src of loadSources()) {
    if (!src.indexPattern) continue;
    const [dir, sub] = src.indexPattern.split("/");
    const indexDir = path.join(src.root, dir, sub);
    const entries = await fsp.readdir(indexDir).catch(() => []);
    for (const name of entries) {
      if (!name.endsWith("-index.md")) continue;
      const abs = path.join(indexDir, name);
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
          path: `${src.name}:${dir}/${sub}/${name}`,
          title,
          description,
          source: src.name,
        });
      } catch {
        /* skip unreadable */
      }
    }
  }
  out.sort((a, b) => a.title.localeCompare(b.title, "zh"));
  return out;
}
