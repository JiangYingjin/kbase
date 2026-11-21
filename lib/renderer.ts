import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import { createHighlighter, type Highlighter } from "shiki";
import path from "node:path";
import fs from "node:fs";
import matter from "gray-matter";
import { loadSources, isIncluded } from "./sources";
import type { ParsedDoc, TocItem } from "./types";

const SHIKI_THEME = "github-light";
const SHIKI_LANGS = [
  "bash", "shellscript", "zsh", "python", "javascript", "typescript",
  "json", "yaml", "toml", "sql", "docker", "nginx", "go", "rust",
  "java", "c", "cpp", "markdown", "html", "css", "xml", "diff", "ini", "csv",
];

let highlighter: Highlighter | null = null;
let highlighterPromise: Promise<Highlighter> | null = null;

export function getHighlighter(): Promise<Highlighter> {
  if (highlighter) return Promise.resolve(highlighter);
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [SHIKI_THEME],
      langs: SHIKI_LANGS,
    }).then((h) => {
      highlighter = h;
      return h;
    });
  }
  return highlighterPromise;
}

export function clearHighlighter(): void {
  highlighter = null;
  highlighterPromise = null;
}

interface TokenLike {
  type: string;
  tag: string;
  content: string;
  info: string;
  attrs: [string, string][] | null;
  children: TokenLike[] | null;
  attrGet(name: string): string | null;
  attrSet(name: string, value: string): void;
}

export function rewriteHref(href: string, relPath: string, source: string = "agents"): string {
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;
  if (href.startsWith("/doc/")) return href;
  const hashIdx = href.indexOf("#");
  const hashPart = hashIdx >= 0 ? href.slice(hashIdx) : "";
  const rawPath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  if (!rawPath) return href;
  if (/\.(png|jpg|jpeg|gif|svg|webp|pdf)(#|$)/i.test(rawPath)) return href;
  const dir = path.posix.dirname(relPath);
  const joined = rawPath.startsWith("/")
    ? rawPath.replace(/^\/+/, "")
    : path.posix.join(dir, rawPath);
  return `/doc/${source}/${joined}${hashPart}`;
}

const TILDE_RE =
  /(~\/[\w\u4e00-\u9fa5.\-/]+\.md(?:#[\w\u4e00-\u9fa5\-]+)?)/g;

/** 将 ~/.agents/xxx.md、~/notes/xxx.md、docs/xxx.md 或相对当前文档目录的路径文本转为 KBase 链接（存在性校验） */
function buildPathLink(
  pathStr: string,
  curRelPath = ""
): { href: string; display: string } | null {
  const hashIdx = pathStr.indexOf("#");
  const file = hashIdx >= 0 ? pathStr.slice(0, hashIdx) : pathStr;
  const hash = hashIdx >= 0 ? pathStr.slice(hashIdx) : "";
  for (const src of loadSources()) {
    const bases = [path.basename(src.root), ...(src.aliases ?? [])];
    for (const base of bases) {
      const prefix = `~/${base}/`;
      if (file.startsWith(prefix)) {
        const rel = file.slice(prefix.length);
        if (isIncluded(rel, src) && fs.existsSync(path.join(src.root, rel))) {
          return { href: `/doc/${src.name}/${rel}${hash}`, display: pathStr };
        }
      } else if (file.startsWith(`${base}/`)) {
        const rel = file.slice(base.length + 1);
        if (isIncluded(rel, src) && fs.existsSync(path.join(src.root, rel))) {
          return { href: `/doc/${src.name}/${rel}${hash}`, display: pathStr };
        }
      }
    }
    if (file.startsWith("docs/") && isIncluded(file, src)) {
      if (fs.existsSync(path.join(src.root, file))) {
        return { href: `/doc/${src.name}/${file}${hash}`, display: pathStr };
      }
    }
  }
  if (curRelPath) {
    for (const src of loadSources()) {
      const rel = path.posix
        .normalize(path.posix.join(path.posix.dirname(curRelPath), file))
        .replace(/^\.\//, "");
      if (
        rel !== file &&
        isIncluded(rel, src) &&
        fs.existsSync(path.join(src.root, rel))
      ) {
        return { href: `/doc/${src.name}/${rel}${hash}`, display: pathStr };
      }
    }
  }
  return null;
}

export async function renderMarkdown(
  raw: string,
  relPath: string,
  source: string = "agents"
): Promise<ParsedDoc> {
  let data: Record<string, unknown> = {};
  let content = raw;
  try {
    const parsed = matter(raw);
    data = parsed.data;
    content = parsed.content;
  } catch {
    /* 个别文档 frontmatter 不合法时降级为全文 */
  }
  const highlighter = await getHighlighter();

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: false,
  });
  // 关闭 fuzzyLink：纯文本 xxx.md 不被误判为 URL（显式协议 URL 仍自动链接）
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
  md.use(anchor, {
    slugify: (anchor as unknown as { slugify?: (s: string) => string }).slugify ??
      ((s: string) => s.trim().toLowerCase().replace(/\s+/g, "-")),
    tabIndex: false,
    permalink: false,
  });
  md.core.ruler.after("inline", "tilde_path_links", (state) => {
    const curRelPath =
      (state as { env?: { relPath?: string } }).env?.relPath ?? "";
    for (const token of state.tokens) {
      if (token.type !== "inline" || !token.children) continue;
      const children = token.children;
      const newChildren: unknown[] = [];
      for (const child of children) {
        if (child.type === "code_inline") {
          const link = buildPathLink(child.content, curRelPath);
          if (link) {
            const open = new state.Token("link_open", "a", 1);
            open.attrSet("href", link.href);
            newChildren.push(open);
            const code = new state.Token("code_inline", "code", 0);
            code.content = link.display;
            newChildren.push(code);
            newChildren.push(new state.Token("link_close", "a", -1));
            continue;
          }
        }
        if (child.type !== "text") {
          newChildren.push(child);
          continue;
        }
        const parts = child.content.split(TILDE_RE);
        if (parts.length === 1) {
          newChildren.push(child);
          continue;
        }
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          if (i % 2 === 1) {
            const link = buildPathLink(part, curRelPath);
            if (link) {
              const open = new state.Token("link_open", "a", 1);
              open.attrSet("href", link.href);
              newChildren.push(open);
              const text = new state.Token("text", "", 0);
              text.content = link.display;
              newChildren.push(text);
              newChildren.push(new state.Token("link_close", "a", -1));
              continue;
            }
          }
          const t = new state.Token("text", "", 0);
          t.content = part;
          newChildren.push(t);
        }
      }
      token.children = newChildren as typeof token.children;
    }
  });

  const fenceHtml = new Map<number, string>();

  md.renderer.rules.fence = (tokens, idx) => {
    const cached = fenceHtml.get(idx);
    if (cached !== undefined) return cached;
    const token = tokens[idx];
    const lang = (token.info || "text").trim().split(/\s+/)[0];
    const result = highlightCode(token.content, lang, highlighter);
    fenceHtml.set(idx, result);
    return result;
  };

  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    const token = tokens[idx];
    const href = token.attrGet("href");
    if (href) {
      const rewritten = rewriteHref(href, relPath, source);
      token.attrSet("href", rewritten);
      if (/^https?:\/\//i.test(rewritten)) {
        token.attrSet("target", "_blank");
        token.attrSet("rel", "noopener noreferrer");
      }
    }
    return self.renderToken(tokens, idx, options);
  };

  const env = { relPath };
  const tokens = md.parse(content, env);

  const html = md.renderer.render(tokens, md.options, env);

  const toc: TocItem[] = [];
  const links: string[] = [];
  const textParts: string[] = [];

  tokens.forEach((t) => {
    if (t.type === "heading_open") {
      const level = Number(t.tag.slice(1));
      if (level >= 1 && level <= 3) {
        const text = extractInlineText(t, tokens);
        const id = t.attrs?.find(([k]) => k === "id")?.[1] ?? "";
        toc.push({ level, text, id });
      }
    } else if (t.type === "inline") {
      textParts.push(collectInlineText(t));
      if (t.children) {
        for (const child of t.children) {
          if (child.type === "link_open") {
            const href = child.attrGet("href");
            if (href && href.startsWith("/doc/") && /\.md(#|$)/i.test(href)) {
              links.push(href);
            }
          }
        }
      }
    } else if (t.type === "code_block") {
      textParts.push(t.content);
    }
  });

  const title =
    (typeof data.title === "string" && data.title.trim() ? data.title : "") ||
    toc.find((t) => t.level === 1)?.text ||
    path.basename(relPath, path.extname(relPath));
  const description =
    typeof data.description === "string" ? data.description.trim() : "";

  return {
    title,
    description,
    toc,
    links,
    html,
    text: textParts.join("\n").replace(/\n{3,}/g, "\n\n"),
  };
}

function extractInlineText(
  headingToken: TokenLike,
  tokens: TokenLike[]
): string {
  const idx = tokens.indexOf(headingToken);
  const next = tokens[idx + 1];
  if (next && next.type === "inline") return collectInlineText(next);
  return "";
}

function collectInlineText(token: TokenLike): string {
  if (!token.children) return token.content || "";
  const parts: string[] = [];
  for (const child of token.children) {
    if (child.type === "text" || child.type === "code_inline") {
      parts.push(child.content);
    } else if (child.type === "image" && child.children) {
      parts.push(collectInlineText(child));
    }
  }
  return parts.join("");
}

function highlightCode(code: string, lang: string, h: Highlighter): string {
  try {
    return h.codeToHtml(code, {
      lang: lang === "" ? "text" : lang,
      theme: SHIKI_THEME,
    });
  } catch {
    try {
      return h.codeToHtml(code, { lang: "text", theme: SHIKI_THEME });
    } catch {
      return `<pre><code>${escapeHtml(code)}</code></pre>`;
    }
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
