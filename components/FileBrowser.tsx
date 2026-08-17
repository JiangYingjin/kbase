"use client";

import { useEffect, useState } from "react";

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
}

interface Props {
  onSelect: (path: string) => void;
  selected: string | null;
}

const FILE_RE = /\.(md|mdc)$/i;

interface SourceRoot {
  source: string;
  include: string[];
  children: TreeNode[] | null;
}

export default function FileBrowser({ onSelect, selected }: Props) {
  const [roots, setRoots] = useState<SourceRoot[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/meta?sources=1");
        const data = await res.json();
        if (cancelled) return;
        const includeRes = await Promise.all(
          (data.sources ?? ["cursor"]).map(async (name: string) => {
            const tr = await fetch(`/api/tree?source=${encodeURIComponent(name)}&dir=`);
            const td = await tr.json();
            const dirs: TreeNode[] = (td.dirs ?? [])
              .filter((d: string) => !d.startsWith("."))
              .map((d: string) => ({
                name: d,
                path: `${name}:${d}`,
                isDir: true,
              }));
            const files: TreeNode[] = (td.files ?? [])
              .filter((f: string) => FILE_RE.test(f))
              .map((f: string) => ({
                name: f,
                path: `${name}:${f}`,
                isDir: false,
              }));
            return {
              source: name,
              include: dirs.map((d) => d.name),
              children: [...dirs, ...files],
            };
          })
        );
        setRoots(includeRes);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && !roots) {
    return <div className="px-3 py-4 text-xs text-gray-500">加载目录…</div>;
  }

  if (!roots) return null;

  return (
    <div className="text-[12.5px] font-mono">
      {roots.map((root) => (
        <div key={root.source}>
          <div className="px-1.5 py-[3px] text-[11px] font-bold text-gray-500 uppercase tracking-wide">
            {root.source}
          </div>
          {root.children?.map((node) => (
            <DirNode
              key={node.path}
              node={node}
              source={root.source}
              depth={0}
              onSelect={onSelect}
              selected={selected}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function DirNode({
  node,
  source,
  depth,
  onSelect,
  selected,
}: {
  node: TreeNode;
  source: string;
  depth: number;
  onSelect: (path: string) => void;
  selected: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [children, setChildren] = useState<TreeNode[] | null>(null);
  const [busy, setBusy] = useState(false);

  const relOf = (p: string) => (p.startsWith(`${source}:`) ? p.slice(source.length + 1) : p);

  const toggle = async () => {
    if (node.isDir && !children && !busy) {
      setBusy(true);
      try {
        const relDir = relOf(node.path);
        const res = await fetch(
          `/api/tree?source=${encodeURIComponent(source)}&dir=${encodeURIComponent(relDir)}`
        );
        const data = await res.json();
        const list: TreeNode[] = [
          ...(data.dirs ?? []).map((d: string) => ({
            name: d,
            path: `${source}:${relDir ? `${relDir}/${d}` : d}`,
            isDir: true,
          })),
          ...(data.files ?? [])
            .filter((f: string) => FILE_RE.test(f))
            .map((f: string) => ({
              name: f,
              path: `${source}:${relDir ? `${relDir}/${f}` : f}`,
              isDir: false,
            })),
        ];
        setChildren(list);
      } finally {
        setBusy(false);
      }
    }
    setOpen((o) => !o);
  };

  const isActive = !node.isDir && selected === node.path;
  const indent = { paddingLeft: `${depth * 14 + 6}px` };

  const handleClick = () => {
    if (node.isDir) {
      void toggle();
    } else {
      onSelect(node.path);
    }
  };

  return (
    <div>
      <div
        onClick={handleClick}
        className={`flex items-center gap-1 px-1 py-[3px] rounded-sm cursor-pointer select-none whitespace-nowrap hover:bg-gray-100 ${
          isActive ? "bg-accent/15 text-accent font-medium" : "text-gray-800"
        }`}
        style={indent}
      >
        {node.isDir ? (
          <span
            className={`inline-block w-3 text-[9px] text-gray-400 transition-transform duration-100 ${
              open ? "rotate-90" : ""
            }`}
          >
            ▶
          </span>
        ) : (
          <span className="inline-block w-3 text-[9px] text-gray-400">·</span>
        )}
        <span className="truncate" title={node.path}>
          {node.name}
        </span>
        {busy && <span className="text-[9px] text-gray-400">…</span>}
      </div>
      {node.isDir && open && (
        <div>
          {children?.map((child) => (
            <DirNode
              key={child.path}
              node={child}
              source={source}
              depth={depth + 1}
              onSelect={onSelect}
              selected={selected}
            />
          ))}
          {children && children.length === 0 && (
            <div
              className="px-3 py-0.5 text-[11px] text-gray-400"
              style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}
            >
              （空）
            </div>
          )}
        </div>
      )}
    </div>
  );
}
