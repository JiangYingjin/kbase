"use client";

import { useEffect, useState } from "react";
import SearchBox from "./SearchBox";
import DocViewer from "./DocViewer";

interface Props {
  initialDoc: string | null;
}

export default function TwoPane({ initialDoc }: Props) {
  const [selected, setSelected] = useState<string | null>(initialDoc);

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
      <aside className="lg:w-[400px] lg:shrink-0 lg:h-full h-[42vh] border-b lg:border-b-0 lg:border-r border-edge overflow-y-auto px-3.5 py-3 bg-base">
        <div className="sticky top-0 bg-base pt-0.5 pb-2">
          <SearchBox onSelect={select} />
        </div>
      </aside>
      <main className="flex-1 min-w-0 h-[58vh] lg:h-full overflow-hidden bg-panel">
        <DocViewer path={selected} onNavigate={select} />
      </main>
    </div>
  );
}
