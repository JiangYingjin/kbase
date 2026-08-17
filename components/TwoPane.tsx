"use client";

import { useEffect, useState } from "react";
import SearchBox from "./SearchBox";
import DocViewer from "./DocViewer";

interface Props {
  initialDoc: string | null;
}

export default function TwoPane({ initialDoc }: Props) {
  const [selected, setSelected] = useState<string | null>(initialDoc);
  const [reveal, setReveal] = useState<string | null>(null);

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
      <aside className="lg:w-[400px] lg:shrink-0 lg:h-full h-[42vh] border-b lg:border-b-0 lg:border-r border-edge flex flex-col overflow-hidden bg-base">
        <SearchBox
          onSelect={select}
          selected={selected}
          revealTarget={reveal}
          onRevealHandled={() => setReveal(null)}
        />
      </aside>
      <main className="flex-1 min-w-0 h-[58vh] lg:h-full overflow-hidden bg-panel">
        <DocViewer path={selected} onNavigate={select} onReveal={setReveal} />
      </main>
    </div>
  );
}


