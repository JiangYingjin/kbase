import "dotenv/config";
import fsp from "node:fs/promises";
import path from "node:path";
import { renderMarkdown } from "../lib/renderer";

async function main(): Promise<void> {
  const relPath = process.argv[2];
  if (!relPath) {
    console.error("usage: pnpm render-cli <relative-path>");
    process.exit(1);
  }
  const root =
    process.env.AGENTS_ROOT ?? process.env.CURSOR_ROOT ?? path.join(process.cwd(), "content");
  const raw = await fsp.readFile(path.join(root, relPath), "utf8");
  const start = Date.now();
  const parsed = await renderMarkdown(raw, relPath);
  console.log(`title: ${parsed.title}`);
  console.log(`description: ${parsed.description.slice(0, 120)}`);
  console.log(`toc: ${JSON.stringify(parsed.toc.slice(0, 8))}`);
  console.log(`links(${parsed.links.length}): ${parsed.links.slice(0, 6).join(", ")}`);
  console.log(`html: ${parsed.html.length} bytes, text: ${parsed.text.length} chars`);
  console.log(`render time: ${Date.now() - start}ms`);
}

void main();
