"use client";

import { useEffect, useState } from "react";
import SearchBox from "./SearchBox";
import FileBrowser from "./FileBrowser";
import DocViewer from "./DocViewer";

interface Props {
  initialDoc: string | null;
}

type Tab = "search" | "files";

export default function TwoPane({ initialDoc }: Props) {
  const [selected, setSelected] = useState<string | null>(initialDoc);
  const [tab, setTab] = useState<Tab>("search");

  const select = (path: string) => {
    setSelected(path);
    window.history.pushState({ doc: path }, "", `/?doc=${encodeURIComponent(path)}`);
  };

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const doc = (e.state as { doc?: string } | null)?.doc;
      setSelected(doc ?? null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return (
    <div className="flex flex-col lg:flex-row h-screen">
      <aside className="lg:w-[400px] lg:shrink-0 lg:h-full h-[42vh] border-b lg:border-b-0 lg:border-r border-edge overflow-y-auto bg-base">
        <div className="sticky top-0 z-10 bg-base px-3.5 pt-3 pb-2 border-b border-edge">
          <div className="flex gap-1 mb-2">
            <TabButton active={tab === "search"} onClick={() => setTab("search")}>
              搜索
            </TabButton>
            <TabButton active={tab === "files"} onClick={() => setTab("files")}>
              文件
            </TabButton>
          </div>
          {tab === "search" && <SearchBox onSelect={select} />}
        </div>
        <div className="px-1.5 py-1.5">
          {tab === "files" && <FileBrowser onSelect={select} selected={selected} />}
        </div>
      </aside>
      <main className="flex-1 min-w-0 h-[58vh] lg:h-full overflow-hidden bg-panel">
        <DocViewer path={selected} onNavigate={select} />
      </main>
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
