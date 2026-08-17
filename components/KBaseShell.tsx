"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SearchBox from "./SearchBox";
import DocViewer from "./DocViewer";

const DEFAULT_SOURCES = ["cursor"];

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
    if (sources.includes(first)) {
      return `${first}:${rest.slice(first.length + 1)}`;
    }
    return `cursor:${rest}`;
  }
  return new URLSearchParams(window.location.search).get("doc");
}

export default function KBaseShell() {
  const [sources, setSources] = useState<string[]>(DEFAULT_SOURCES);
  const [docPath, setDocPath] = useState<string | null>(null);
  const [reveal, setReveal] = useState<string | null>(null);

  // 初始解析（sources 加载完成后定位深链文档）
  useEffect(() => {
    fetch("/api/meta?sources=1")
      .then((r) => r.json())
      .then((d) => {
        const list = d.sources ?? DEFAULT_SOURCES;
        setSources(list);
        setDocPath(parseFromLocation(list));
      })
      .catch(() => setDocPath(parseFromLocation(DEFAULT_SOURCES)));
  }, []);

  // 浏览器后退/前进
  useEffect(() => {
    const onPop = () => setDocPath(parseFromLocation(sources));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [sources]);

  const select = useCallback((path: string) => {
    window.history.pushState({}, "", `/doc/${path.replace(":", "/")}`);
    setDocPath(path);
  }, []);

  return (
    <div className="flex flex-col lg:flex-row h-screen">
      <aside className="lg:w-[400px] lg:shrink-0 lg:h-full h-[42vh] border-b lg:border-b-0 lg:border-r border-edge flex flex-col overflow-hidden bg-base">
        <SearchBox
          onSelect={select}
          selected={docPath}
          revealTarget={reveal}
          onRevealHandled={() => setReveal(null)}
        />
      </aside>
      <main className="flex-1 min-w-0 h-[58vh] lg:h-full overflow-hidden bg-panel">
        <DocViewer path={docPath} onNavigate={select} onReveal={setReveal} />
      </main>
    </div>
  );
}
