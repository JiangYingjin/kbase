"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

interface Hit {
  path: string;
  title: string;
  type: string;
  domain: string;
  isIndex: boolean;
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

const TYPE_LABEL: Record<string, string> = {
  doc: "doc",
  rule: "rule",
  skill: "skill",
  script: "script",
  root: "root",
};

const TYPE_COLOR: Record<string, string> = {
  doc: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  rule: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  skill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  script: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  root: "bg-gray-500/15 text-gray-300 border-gray-500/30",
};

function cleanFrag(s: string | undefined): string {
  if (!s) return "";
  return s.replace(/<\/?em>/g, "").replace(/\*\*/g, "").replace(/`/g, "");
}

export default function SearchBox() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [timeMs, setTimeMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [filter, setFilter] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (query: string, typeFilter: string) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!query.trim() && !typeFilter) {
        setResults([]);
        setTotal(0);
        return;
      }
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: query });
        if (typeFilter) params.set("type", typeFilter);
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
    const timer = setTimeout(() => void runSearch(q, filter), 150);
    return () => clearTimeout(timer);
  }, [q, filter, runSearch]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (active >= 0 && results[active]) {
        window.location.href = `/doc/${results[active].path}`;
      }
    } else if (e.key === "Escape") {
      setQ("");
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="relative">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="搜索 docs / rules / skills / scripts…"
          className="w-full rounded-xl bg-panel border border-edge px-4 py-3.5 text-base outline-none placeholder:text-gray-500 focus:border-accent transition-colors"
          autoFocus
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
          {loading ? "…" : q ? `${total} 条 · ${timeMs}ms` : ""}
        </div>
      </div>

      <div className="flex gap-2 mt-3 flex-wrap">
        {["", "doc", "rule", "skill", "script"].map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-3 py-1 rounded-full text-xs border transition-colors ${
              filter === t
                ? "bg-accent/20 text-accent border-accent/50"
                : "bg-panel text-gray-400 border-edge hover:border-accent/40"
            }`}
          >
            {t === "" ? "全部" : TYPE_LABEL[t]}
          </button>
        ))}
      </div>

      {results.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {results.map((hit, i) => (
            <li key={hit.path}>
              <Link
                href={`/doc/${hit.path}`}
                onMouseEnter={() => setActive(i)}
                className={`block rounded-lg border px-4 py-3 transition-colors ${
                  i === active
                    ? "bg-accent/10 border-accent/40"
                    : "bg-panel border-edge hover:border-accent/30"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded border ${TYPE_COLOR[hit.type] ?? TYPE_COLOR.doc}`}
                  >
                    {TYPE_LABEL[hit.type] ?? hit.type}
                  </span>
                  <span
                    className="font-medium text-[15px]"
                    dangerouslySetInnerHTML={{
                      __html: hit._formatted?.title ?? hit.title,
                    }}
                  />
                </div>
                {cleanFrag(hit._formatted?.description) && (
                  <div
                    className="mt-1 text-[13px] text-gray-400 line-clamp-2"
                    dangerouslySetInnerHTML={{
                      __html: cleanFrag(hit._formatted?.description),
                    }}
                  />
                )}
                <div className="mt-1.5 text-[11px] text-gray-600 font-mono">
                  {hit.path}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!q && !filter && (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="col-span-full text-xs text-gray-500 mb-1">
            域索引节点（docs/index/）
          </div>
          <PortalGrid />
        </div>
      )}
    </div>
  );
}

function PortalGrid() {
  const [items, setItems] = useState<Array<{ path: string; title: string; description: string }>>([]);
  useEffect(() => {
    fetch("/api/meta?portal=1")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => {});
  }, []);
  if (items.length === 0) return null;
  return items.map((it) => (
    <Link
      key={it.path}
      href={`/doc/${it.path}`}
      className="block rounded-lg border border-edge bg-panel px-3.5 py-2.5 hover:border-accent/40 transition-colors"
    >
      <div className="text-[13px] font-medium text-gray-200">{it.title}</div>
      {it.description && (
        <div className="mt-0.5 text-[11px] text-gray-500 line-clamp-1">
          {it.description}
        </div>
      )}
    </Link>
  ));
}
