"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import FileBrowser from "./FileBrowser";
import { loadUiState, updateUiState } from "@/lib/ui-state";
import { DEFAULT_SOURCE, canonicalSource, sourceLabel } from "@/lib/source-labels";

/** source:rel -> /doc/<source>/<rel>（Recent 等直接拼 href 时使用） */
function docHref(path: string): string {
  return `/doc/${path.replace(":", "/")}`;
}

interface Hit {
  path: string;
  title: string;
  type: string;
  domain: string;
  isIndex: boolean;
  source: string;
  mtime: number;
  _formatted?: {
    title?: string;
    description?: string;
  };
}

interface SearchResponse {
  hits: Hit[];
  total: number;
  timeMs: number;
}

interface Props {
  onSelect: (path: string) => void;
  selected: string | null;
  revealTarget?: string | null;
  onRevealHandled?: () => void;
}

type Tab = "search" | "files";

const TYPE_LABEL: Record<string, string> = {
  doc: "doc",
  rule: "rule",
  skill: "skill",
  script: "script",
  root: "root",
};

const RECENT_PAGE_SIZE = 30;

const TYPE_COLOR: Record<string, string> = {
  doc: "bg-blue-100 text-blue-700 border-blue-200",
  rule: "bg-amber-100 text-amber-700 border-amber-200",
  skill: "bg-emerald-100 text-emerald-700 border-emerald-200",
  script: "bg-purple-100 text-purple-700 border-purple-200",
  root: "bg-gray-100 text-gray-600 border-gray-200",
};

function cleanFrag(s: string | undefined): string {
  if (!s) return "";
  return s.replace(/<\/?em>/g, "").replace(/\*\*/g, "").replace(/`/g, "");
}

function relTime(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 天前`;
  return new Date(ms).toLocaleDateString("zh-CN");
}

export default function SearchBox({
  onSelect,
  selected,
  revealTarget,
  onRevealHandled,
}: Props) {
  const [tab, setTab] = useState<Tab>("search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [timeMs, setTimeMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [filter, setFilter] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState("");
  const [pendingReveal, setPendingReveal] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (query: string, typeFilter: string, srcFilter: string = "") => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!query.trim() && !typeFilter && !srcFilter) {
        setResults([]);
        setTotal(0);
        return;
      }
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: query });
        if (typeFilter) params.set("type", typeFilter);
        if (srcFilter) params.set("source", srcFilter);
        const res = await fetch(`/api/search?${params}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as SearchResponse;
        if (!controller.signal.aborted) {
          setResults(data.hits);
          setTotal(data.total);
          setTimeMs(data.timeMs);
          setActive(-1);
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setResults([]);
          setTotal(0);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => void runSearch(q, filter, sourceFilter), 150);
    return () => clearTimeout(timer);
  }, [q, filter, sourceFilter, runSearch]);

  useEffect(() => {
    fetch("/api/meta?sources=1")
      .then((r) => r.json())
      .then((d) => setSources(d.sources ?? [DEFAULT_SOURCE]))
      .catch(() => {});
  }, []);

  // 恢复持久化的界面状态（刷新后保持浏览上下文）
  useEffect(() => {
    const s = loadUiState();
    if (s.tab === "search" || s.tab === "files") setTab(s.tab);
    if (typeof s.q === "string") setQ(s.q);
    if (typeof s.filter === "string") setFilter(s.filter);
    if (typeof s.sourceFilter === "string") setSourceFilter(canonicalSource(s.sourceFilter));
  }, []);

  // 防抖保存界面状态
  useEffect(() => {
    const t = setTimeout(
      () => updateUiState({ tab, q, filter, sourceFilter }),
      300
    );
    return () => clearTimeout(t);
  }, [tab, q, filter, sourceFilter]);

  useEffect(() => {
    if (revealTarget) {
      setTab("files");
      setPendingReveal(revealTarget);
      onRevealHandled?.();
    }
  }, [revealTarget, onRevealHandled]);

  const clearQuery = () => {
    setQ("");
    setResults([]);
    setTotal(0);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (active >= 0 && results[active]) {
        onSelect(results[active].path);
      }
    } else if (e.key === "Escape") {
      clearQuery();
    }
  };

  const showRecent = !q && !filter && !sourceFilter;

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 px-3.5 pt-3 pb-2 border-b border-edge bg-surface">
        <div className="hidden lg:flex gap-1 mb-2">
          <TabButton active={tab === "search"} onClick={() => setTab("search")}>
            搜索
          </TabButton>
          <TabButton active={tab === "files"} onClick={() => setTab("files")}>
            文件
          </TabButton>
        </div>

        <div className="relative">
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="搜索 docs / rules / skills / notes…"
            className="w-full rounded-lg bg-panel border border-edge px-3 py-2 text-base lg:text-sm outline-none placeholder:text-gray-500 focus:border-accent transition-colors pr-16"
          />
          <div className="absolute right-8 top-1/2 -translate-y-1/2 text-[11px] text-gray-600 pointer-events-none">
            {loading ? "…" : q ? `${total} 条 · ${timeMs}ms` : ""}
          </div>
          {q && (
            <button
              onClick={clearQuery}
              title="清除"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          )}
        </div>

        <div className="flex gap-1.5 mt-2 overflow-x-auto whitespace-nowrap pb-0.5 lg:flex-wrap lg:overflow-visible">
          {["", "doc", "rule", "skill", "script"].map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 lg:px-2.5 lg:py-0.5 rounded-full text-[12px] lg:text-[11px] border transition-colors ${
                filter === t
                  ? "bg-accent/20 text-accent border-accent/50"
                  : "bg-panel text-gray-600 border-edge hover:border-accent/40"
              }`}
            >
              {t === "" ? "全部" : TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        {sources.length > 1 && (
          <div className="flex gap-1.5 mt-1.5 overflow-x-auto whitespace-nowrap pb-0.5 lg:flex-wrap lg:overflow-visible">
            {["", ...sources].map((src) => (
              <button
                key={src}
                onClick={() => setSourceFilter(src)}
                className={`px-3 py-1.5 lg:px-2.5 lg:py-0.5 rounded-full text-[12px] lg:text-[11px] border transition-colors ${
                  sourceFilter === src
                    ? "bg-teal-100 text-teal-700 border-teal-200"
                    : "bg-panel text-gray-600 border-edge hover:border-teal-300"
                }`}
              >
                {src === "" ? "全部源" : sourceLabel(src)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="lg:hidden shrink-0 border-t border-edge flex bg-surface">
        <BottomTab active={tab === "search"} onClick={() => setTab("search")} label="搜索" />
        <BottomTab active={tab === "files"} onClick={() => setTab("files")} label="文件" />
      </div>
      <div className="flex-1 overflow-y-auto min-h-0 px-1.5 py-1.5">
        <div className={tab === "files" ? "" : "hidden"}>
          <FileBrowser
            onSelect={onSelect}
            selected={selected}
            revealPath={pendingReveal}
            onRevealDone={() => setPendingReveal(null)}
          />
        </div>
        <div className={tab === "search" ? "" : "hidden"}>
        {results.length > 0 ? (
          <ul className="space-y-1">
            {results.map((hit, i) => (
              <li key={hit.path}>
                <a
                  href={docHref(hit.path)}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelect(hit.path);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`block rounded-md border px-3 py-2.5 lg:py-1.5 transition-colors ${
                    i === active
                      ? "bg-accent/10 border-accent/40"
                      : "bg-panel border-edge hover:border-accent/30 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {hit.source && hit.source !== DEFAULT_SOURCE && (
                      <span className="text-[9px] px-1 py-px rounded border bg-teal-50 text-teal-600 border-teal-200">
                        {sourceLabel(hit.source)}
                      </span>
                    )}
                    <span
                      className={`text-[9px] px-1 py-px rounded border ${TYPE_COLOR[hit.type] ?? TYPE_COLOR.doc}`}
                    >
                      {TYPE_LABEL[hit.type] ?? hit.type}
                    </span>
                    <span
                      className="font-medium text-[13px] truncate"
                      dangerouslySetInnerHTML={{
                        __html: hit._formatted?.title ?? hit.title,
                      }}
                    />
                  </div>
                  {cleanFrag(hit._formatted?.description) && (
                    <div
                      className="mt-0.5 text-[12px] text-gray-600 line-clamp-1"
                      dangerouslySetInnerHTML={{
                        __html: cleanFrag(hit._formatted?.description),
                      }}
                    />
                  )}
                  <div className="mt-0.5 text-[10px] text-gray-700 font-mono truncate">
                    {hit.path}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        ) : showRecent ? (
          <div className="space-y-4">
            <div>
              <div className="px-1.5 pt-1 pb-1 text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                最近更新
              </div>
              <RecentFiles onSelect={onSelect} />
            </div>
          </div>
        ) : null}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-md text-xs transition-colors ${
        active
          ? "bg-accent/15 text-accent font-medium"
          : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
      }`}
    >
      {children}
    </button>
  );
}

function BottomTab({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-2.5 text-[13px] transition-colors ${
        active
          ? "text-accent font-medium border-t-2 border-accent"
          : "text-gray-500 border-t-2 border-transparent"
      }`}
    >
      {label}
    </button>
  );
}

function RecentFiles({ onSelect }: { onSelect: (path: string) => void }) {
  const [items, setItems] = useState<Hit[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const refreshLatest = useCallback(async () => {
    try {
      const r = await fetch(`/api/search?sort=mtime:desc&limit=${RECENT_PAGE_SIZE}&page=1`, { cache: "no-store" });
      const d = await r.json();
      const hits: Hit[] = d.hits ?? [];
      if (hits.length === 0) return;
      setItems((prev) => {
        const known = new Map(prev.map((hit) => [hit.path, hit]));
        const changed = hits.filter((hit) => {
          const current = known.get(hit.path);
          return !current || hit.mtime > current.mtime;
        });
        if (changed.length === 0) return prev;
        const changedPaths = new Set(changed.map((hit) => hit.path));
        return [...changed, ...prev.filter((hit) => !changedPaths.has(hit.path))];
      });
    } catch {
      /* WebSocket 与兜底刷新失败时保留当前列表 */
    }
  }, []);

  const loadPage = useCallback(
    async (p: number) => {
      setLoading(true);
      try {
        const r = await fetch(
          `/api/search?sort=mtime:desc&limit=${RECENT_PAGE_SIZE}&page=${p}`,
          { cache: "no-store" }
        );
        const d = await r.json();
        const hits: Hit[] = d.hits ?? [];
        setItems((prev) => {
          const seen = new Set(prev.map((h) => h.path));
          return [...prev, ...hits.filter((h) => !seen.has(h.path))];
        });
        setHasMore(hits.length >= RECENT_PAGE_SIZE);
        setPage(p);
      } catch {
        /* 加载失败静默，可再次触发 */
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadPage(1);
  }, [loadPage]);

  // WebSocket 负责实时通知；连接恢复时立即补查，避免断线期间漏掉更新。
  useEffect(() => {
    let closed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 1000;
    let socket: WebSocket | null = null;

    const connect = () => {
      if (closed) return;
      const url = new URL("/ws/index-events", window.location.href);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.addEventListener("open", () => {
        retryDelay = 1000;
        void refreshLatest();
      });
      socket.addEventListener("message", (event) => {
        try {
          if (JSON.parse(String(event.data)).type === "index-updated") void refreshLatest();
        } catch {
          /* 忽略格式错误的通知 */
        }
      });
      socket.addEventListener("close", () => {
        if (closed) return;
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      });
      socket.addEventListener("error", () => socket?.close());
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    };
  }, [refreshLatest]);

  // 长连接不可用时每 5 分钟对账一次，避免静默断线造成长期不刷新。
  useEffect(() => {
    const poll = setInterval(() => void refreshLatest(), 5 * 60_000);
    return () => clearInterval(poll);
  }, [refreshLatest]);

  // 每分钟 tick：让 "X 分钟前" 相对时间自动走时
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          void loadPage(page + 1);
        }
      },
      { rootMargin: "200px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [page, hasMore, loading, loadPage]);

  if (items.length === 0 && !loading) return null;
  return (
    <div>
      <ul className="space-y-0.5">
        {items.map((hit) => (
          <li key={hit.path}>
            <a
              href={docHref(hit.path)}
              onClick={(e) => {
                e.preventDefault();
                onSelect(hit.path);
              }}
              className="flex items-baseline gap-2 px-2 py-1 rounded-md hover:bg-gray-100 cursor-pointer"
            >
              <span className="text-[12px] text-gray-800 truncate flex-1">
                {hit.title}
              </span>
              <span className="text-[10px] text-gray-600 shrink-0">
                {relTime(hit.mtime)}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {loading && (
        <div className="px-2 py-2 text-[11px] text-gray-600 text-center">
          加载中…
        </div>
      )}
      {!loading && hasMore && (
        <div ref={sentinelRef} className="h-4" aria-hidden="true" />
      )}
      {!hasMore && items.length > RECENT_PAGE_SIZE && (
        <div className="px-2 py-2 text-[11px] text-gray-400 text-center">
          已加载全部
        </div>
      )}
    </div>
  );
}

