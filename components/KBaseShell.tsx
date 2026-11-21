"use client";

import { useCallback, useEffect, useState } from "react";
import SearchBox from "./SearchBox";
import DocViewer from "./DocViewer";
import { DEFAULT_SOURCE, canonicalSource } from "@/lib/source-labels";

const DEFAULT_SOURCES = [DEFAULT_SOURCE];

function parseFromLocation(sources: string[]): string | null {
  const path = window.location.pathname;
  if (path.startsWith("/doc/")) {
    let rest = path.slice("/doc/".length);
    try {
      rest = decodeURIComponent(rest);
    } catch {
      /* 已解码 */
    }
    if (!rest) return null;
    const first = rest.split("/")[0];
    const canonical = canonicalSource(first);
    if (sources.includes(canonical) && (first === canonical || first === "cursor")) {
      return `${canonical}:${rest.slice(first.length + 1)}`;
    }
    return `${DEFAULT_SOURCE}:${rest}`;
  }
  return new URLSearchParams(window.location.search).get("doc");
}

export default function KBaseShell() {
  const [sources, setSources] = useState<string[]>(DEFAULT_SOURCES);
  const [docPath, setDocPath] = useState<string | null>(null);
  const [reveal, setReveal] = useState<string | null>(null);
  // 移动端视图：browse（浏览）| read（阅读）；桌面双栏不受影响
  const [view, setView] = useState<"browse" | "read">("browse");

  // 旧 URL 兼容：/doc/cursor/... -> /doc/agents/...
  useEffect(() => {
    const p = window.location.pathname;
    if (p.startsWith("/doc/cursor/")) {
      window.history.replaceState(
        { kbase: true },
        "",
        `/doc/${DEFAULT_SOURCE}/` + p.slice("/doc/cursor/".length)
      );
    }
  }, []);

  // 初始解析（sources 加载完成后定位深链文档）
  useEffect(() => {
    fetch("/api/meta?sources=1")
      .then((r) => r.json())
      .then((d) => {
        const list = d.sources ?? DEFAULT_SOURCES;
        setSources(list);
        const initial = parseFromLocation(list);
        setDocPath(initial);
        if (initial) setView("read");
      })
      .catch(() => {
        const initial = parseFromLocation(DEFAULT_SOURCES);
        setDocPath(initial);
        if (initial) setView("read");
      });
  }, []);

  // 浏览器后退/前进：URL 变化同步文档与视图
  useEffect(() => {
    const onPop = () => {
      const next = parseFromLocation(sources);
      setDocPath(next);
      if (!next) setView("browse");
      else setView("read");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [sources]);

  const select = useCallback((path: string) => {
    window.history.pushState({ kbase: true }, "", `/doc/${path.replace(":", "/")}`);
    setDocPath(path);
    setView("read");
  }, []);

  /** 移动端返回：有站内历史则回退，否则回首页浏览态 */
  const back = useCallback(() => {
    if (window.history.state?.kbase) {
      window.history.back();
    } else {
      window.history.pushState({}, "", "/");
      setDocPath(null);
      setView("browse");
    }
  }, []);

  const showRead = view === "read" && docPath;

  return (
    <div className="h-screen flex flex-col lg:flex-row overflow-hidden">
      <aside
        className={`${
          showRead ? "hidden" : "flex"
        } lg:flex lg:w-[400px] lg:shrink-0 lg:h-full flex-col overflow-hidden bg-surface ${
          showRead ? "" : "h-full"
        }`}
      >
        <SearchBox
          onSelect={select}
          selected={docPath}
          revealTarget={reveal}
          onRevealHandled={() => setReveal(null)}
        />
      </aside>
      <main
        className={`${
          showRead ? "flex" : "hidden"
        } lg:flex flex-1 min-w-0 lg:h-full flex-col overflow-hidden bg-panel ${
          showRead ? "h-full" : ""
        }`}
      >
        <DocViewer path={docPath} onNavigate={select} onReveal={setReveal} onBack={back} />
      </main>
    </div>
  );
}
