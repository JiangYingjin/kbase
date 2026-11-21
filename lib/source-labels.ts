/** 数据源展示名与兼容别名（前后端共用）。 */
export const DEFAULT_SOURCE = "agents";

const LABELS: Record<string, string> = {
  agents: "Agents",
  cursor: "Agents",
  notes: "Notes",
};

export function sourceLabel(name: string): string {
  return LABELS[name] ?? name;
}

/** 旧源名兼容：cursor -> agents */
export function canonicalSource(name: string): string {
  return name === "cursor" ? DEFAULT_SOURCE : name;
}
