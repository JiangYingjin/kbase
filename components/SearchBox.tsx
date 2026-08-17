"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Hit {
  path: string;
  title: string;
  type: string;
  domain: string;
  isIndex: boolean;
  source: string;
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

interface Props {
  onSelect: (path: string) => void;
}

export default function SearchBox({ onSelect }: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [timeMs, setTimeMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [filter, setFilter] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (query: string, typeFilter: string, srcFilter: string = "") => {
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
      .then((d) => setSources(d.sources ?? []))
      .catch(() => {});
  }, []);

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
      setQ("");
    }
  };

  return (
    <div className="w-full">
      <div className="relative">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="搜索 docs / rules / skills / scripts…"
          className="w-full rounded-lg bg-panel border border-edge px-3 py-2 text-sm outline-none placeholder:text-gray-500 focus:border-accent transition-colors"
          autoFocus
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-600">
          {loading ? "…" : q ? `${total} 条 · ${timeMs}ms` : ""}
        </div>
      </div>

      <div className="flex gap-1.5 mt-2 flex-wrap">
        {["", "doc", "rule", "skill", "script"].map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] border transition-colors ${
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
        <div className="flex gap-1.5 mt-1.5 flex-wrap">
          {["", ...sources].map((src) => (
            <button
              key={src}
              onClick={() => setSourceFilter(src)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] border transition-colors ${
                sourceFilter === src
                  ? "bg-teal-100 text-teal-700 border-teal-200"
                  : "bg-panel text-gray-600 border-edge hover:border-teal-300"
              }`}
            >
              {src === "" ? "全部源" : src}
            </button>
          ))}
        </div>
      )}

      {results.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {results.map((hit, i) => (
            <li key={hit.path}>
              <a
                href={`/doc/${hit.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelect(hit.path);
                }}
                onMouseEnter={() => setActive(i)}
                className={`block rounded-md border px-3 py-1.5 transition-colors ${
                  i === active
                    ? "bg-accent/10 border-accent/40"
                    : "bg-panel border-edge hover:border-accent/30 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {hit.source && hit.source !== "cursor" && (
                    <span className="text-[9px] px-1 py-px rounded border bg-teal-50 text-teal-600 border-teal-200">
                      {hit.source}
                    </span>
                  )}
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded border ${TYPE_COLOR[hit.type] ?? TYPE_COLOR.doc}`}
                  >
                    {TYPE_LABEL[hit.type] ?? hit.type}
                  </span>
                  <span
                    className="font-medium text-[13px]"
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
      )}

      {!q && !filter && (
        <div className="mt-4 grid grid-cols-1 gap-1.5">
          <div className="col-span-full text-xs font-medium text-gray-600 mb-1">
            域索引节点（docs/index/）
          </div>
          <PortalGrid onSelect={onSelect} />
        </div>
      )}
    </div>
  );
}

function PortalGrid({ onSelect }: { onSelect: (path: string) => void }) {
  const [items, setItems] = useState<Array<{ path: string; title: string; description: string }>>([]);
  useEffect(() => {
    fetch("/api/meta?portal=1")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => {});
  }, []);
  if (items.length === 0) return null;
  return items.map((it) => (
    <a
      key={it.path}
      href={`/doc/${it.path}`}
      onClick={(e) => {
        e.preventDefault();
        onSelect(it.path);
      }}
      className="block rounded-md border border-edge bg-panel px-3 py-1.5 hover:border-accent/40 transition-colors cursor-pointer"
    >
      <div className="text-[12px] font-medium text-gray-800">{it.title}</div>
      {it.description && (
        <div className="mt-0.5 text-[10px] text-gray-600 line-clamp-1">
          {it.description}
        </div>
      )}
    </a>
  ));
}
