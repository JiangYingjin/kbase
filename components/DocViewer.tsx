"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_SOURCE, canonicalSource, sourceLabel } from "@/lib/source-labels";

interface DocData {
  path: string;
  title: string;
  description: string;
  html: string;
  toc: { level: number; text: string; id: string }[];
  links: string[];
}

interface Props {
  path: string | null;
  onNavigate: (path: string) => void;
  onReveal?: (path: string) => void;
  onBack?: () => void;
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function normalizeHeading(s: string): string {
  return s
    .toLowerCase()
    .replace(/[、：:，,。.！!？?（）()\[\]【】\s-]+/g, "");
}

/** 解析 URL hash 对应的锚点 id：精确匹配 → 编码匹配 → 标题模糊匹配（忽略标点） */
function resolveAnchorId(doc: DocData, hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  if (document.getElementById(raw)) return raw;
  try {
    const encoded = encodeURIComponent(raw);
    if (document.getElementById(encoded)) return encoded;
  } catch {
    /* 非法编码序列，忽略 */
  }
  const normalized = normalizeHeading(decodeSafe(raw));
  if (!normalized) return null;
  for (const t of doc.toc) {
    if (normalizeHeading(t.text) === normalized) return t.id;
  }
  return null;
}

export default function DocViewer({ path, onNavigate, onReveal, onBack }: Props) {
  const [doc, setDoc] = useState<DocData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [knownSources, setKnownSources] = useState<string[]>([DEFAULT_SOURCE]);
  const abortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (p: string) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(false);
      setDoc(null);
      try {
        const res = await fetch(`/api/doc?path=${encodeURIComponent(p.split("#")[0])}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("not found");
        const data = (await res.json()) as DocData;
        if (!controller.signal.aborted) {
          setDoc(data);
          document.title = `${data.title} · KBase`;
          rootRef.current?.scrollTo({ top: 0 });
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setError(true);
          document.title = "文档不存在 · KBase";
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (path) void load(path);
  }, [path, load]);

  useEffect(() => {
    fetch("/api/meta?sources=1")
      .then((r) => r.json())
      .then((d) => setKnownSources(d.sources ?? [DEFAULT_SOURCE]))
      .catch(() => {});
  }, []);

  const handleRelated = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    const target = href.replace(/^\/doc\//, "");
    if (!target) return;
    const seg = target.split("/");
    const canonical = canonicalSource(seg[0]);
    if (knownSources.includes(seg[0]) || knownSources.includes(canonical)) {
      onNavigate(`${canonical}:${seg.slice(1).join("/")}`);
    } else {
      onNavigate(target);
    }
  };

  const scrollToId = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToAnchor = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const target = `#${id}`;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", target);
    }
    scrollToId(id);
  };

  // 深链 / 前进后退：文档渲染完成后按 URL hash 定位锚点
  useEffect(() => {
    if (!doc) return;
    const hash = window.location.hash;
    if (!hash) return;
    const id = resolveAnchorId(doc, hash);
    if (id) scrollToId(id);
  }, [doc, scrollToId]);

  // 文档内 #锚点 链接点击 / 手动改 hash：跟随定位
  useEffect(() => {
    const onHash = () => {
      if (!doc) return;
      const hash = window.location.hash;
      if (!hash) return;
      const id = resolveAnchorId(doc, hash);
      if (id) scrollToId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [doc, scrollToId]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-gray-500">
        加载中…
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-gray-500">
        文档不存在或无法读取
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2 text-gray-500">
        <div className="text-lg font-medium text-gray-700">KBase</div>
        <div className="text-sm">在左侧搜索并选择文档，内容将显示在此处</div>
      </div>
    );
  }

  const breadcrumbSource = doc.path.includes(":") ? doc.path.split(":")[0] : DEFAULT_SOURCE;
  const breadcrumbRel = doc.path.includes(":") ? doc.path.split(":")[1] : doc.path;
  const breadcrumbs = breadcrumbRel.split("/");
  const showToc = doc.toc.length > 1;

  return (
    <div ref={rootRef} className="h-full overflow-y-auto px-4 lg:px-6 py-3 lg:py-5">
      <div className="max-w-5xl mx-auto">
        {onBack && (
          <div className="lg:hidden flex items-center gap-2 mb-3 -mx-1">
            <button
              onClick={onBack}
              className="flex items-center gap-1 shrink-0 whitespace-nowrap px-2 py-1.5 rounded-md text-accent text-sm hover:bg-blue-50 active:bg-blue-100 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M17 10a.75.75 0 01-.75.75H5.612l4.158 3.96a.75.75 0 11-1.04 1.08l-5.5-5.25a.75.75 0 010-1.08l5.5-5.25a.75.75 0 111.04 1.08L5.612 9.25H16.25A.75.75 0 0117 10z"
                  clipRule="evenodd"
                />
              </svg>
              返回
            </button>
            <span className="text-[13px] text-gray-600 truncate min-w-0 flex-1">{doc.title}</span>
          </div>
        )}
        <div
          onClick={() => onReveal?.(doc.path)}
          title="在文件树中定位"
          className="flex items-center gap-1.5 text-xs text-gray-700 font-mono mb-2.5 flex-wrap cursor-pointer hover:text-accent transition-colors w-fit"
        >
          <span className="text-teal-700">{sourceLabel(breadcrumbSource)}</span>
          <span className="text-gray-500">/</span>
          {breadcrumbs.map((seg, i) => {
            const isLast = i === breadcrumbs.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-gray-700">/</span>}
                {isLast ? (
                  <span className="text-gray-700">{seg}</span>
                ) : (
                  <span className="text-gray-600">{seg}</span>
                )}
              </span>
            );
          })}
        </div>

        <div className="flex gap-8">
          <article className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-gray-900 mb-0.5">{doc.title}</h1>
            {doc.description && (
              <div className="text-[12px] text-gray-600 mb-3 leading-relaxed">
                {doc.description}
              </div>
            )}
            <div
              className="md-body mt-4"
              dangerouslySetInnerHTML={{ __html: doc.html }}
            />
          </article>

          {showToc && (
            <aside className="hidden xl:block w-48 shrink-0">
              <div className="sticky top-0 border-l border-edge pl-4 max-h-[calc(100vh-3rem)] overflow-y-auto">
                <div className="text-[11px] text-gray-600 mb-1 uppercase tracking-wider">
                  目录
                </div>
                {doc.toc.map((t, i) => (
                  <a
                    key={i}
                    href={`#${t.id}`}
                    onClick={(e) => scrollToAnchor(e, t.id)}
                    className={`block py-0.5 text-[11px] text-gray-700 hover:text-accent truncate ${
                      t.level > 2 ? "pl-3" : ""
                    } ${t.level > 3 ? "pl-6" : ""}`}
                  >
                    {t.text}
                  </a>
                ))}
              </div>
            </aside>
          )}
        </div>

        {doc.links.length > 0 && (
          <div className="mt-6 pt-3 border-t border-edge">
            <div className="text-[11px] text-gray-600 mb-1 uppercase tracking-wider">
              相关文档
            </div>
            <div className="flex flex-wrap gap-2">
              {doc.links.map((href, i) => (
                <a
                  key={i}
                  href={href}
                  onClick={(e) => handleRelated(e, href)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-panel border border-edge text-gray-600 hover:text-accent hover:border-accent/40 transition-colors cursor-pointer"
                >
                  {decodeURIComponent(href.split("/").pop()?.split("#")[0] ?? href)}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
