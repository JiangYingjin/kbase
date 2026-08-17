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

const ROOT_DIRS = ["docs", "rules", "skills", "scripts"];
const FILE_RE = /\.(md|mdc)$/i;

export default function FileBrowser({ onSelect, selected }: Props) {
  const [roots, setRoots] = useState<TreeNode[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/tree?dir=");
        const data = await res.json();
        if (cancelled) return;
        const dirs: TreeNode[] = ROOT_DIRS.filter((d) =>
          data.dirs.includes(d)
        ).map((d) => ({ name: d, path: d, isDir: true }));
        const files: TreeNode[] = (data.files ?? [])
          .filter((f: string) => FILE_RE.test(f))
          .map((f: string) => ({ name: f, path: f, isDir: false }));
        setRoots([...dirs, ...files]);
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
      {roots.map((node) => (
        <DirNode
          key={node.path}
          node={node}
          depth={0}
          onSelect={onSelect}
          selected={selected}
        />
      ))}
    </div>
  );
}

function DirNode({
  node,
  depth,
  onSelect,
  selected,
}: {
  node: TreeNode;
  depth: number;
  onSelect: (path: string) => void;
  selected: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [children, setChildren] = useState<TreeNode[] | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (node.isDir && !children && !busy) {
      setBusy(true);
      try {
        const res = await fetch(`/api/tree?dir=${encodeURIComponent(node.path)}`);
        const data = await res.json();
        const list: TreeNode[] = [
          ...(data.dirs ?? []).map((d: string) => ({
            name: d,
            path: `${node.path}/${d}`,
            isDir: true,
          })),
          ...(data.files ?? [])
            .filter((f: string) => FILE_RE.test(f))
            .map((f: string) => ({
              name: f,
              path: `${node.path}/${f}`,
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
          {node.isDir ? node.name : node.name}
        </span>
        {busy && <span className="text-[9px] text-gray-400">…</span>}
      </div>
      {node.isDir && open && (
        <div>
          {children?.map((child) => (
            <DirNode
              key={child.path}
              node={child}
              depth={depth + 1}
              onSelect={onSelect}
              selected={selected}
            />
          ))}
          {children && children.length === 0 && (
            <div className="px-3 py-0.5 text-[11px] text-gray-400" style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}>
              （空）
            </div>
          )}
        </div>
      )}
    </div>
  );
}
