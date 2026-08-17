export type DocType = "doc" | "rule" | "skill" | "script" | "root";

export interface TocItem {
  level: number;
  text: string;
  id: string;
}

export interface ParsedDoc {
  title: string;
  description: string;
  toc: TocItem[];
  links: string[];
  html: string;
  text: string;
}

export interface DocRecord {
  id: string;
  source: string;
  path: string;
  title: string;
  description: string;
  content: string;
  type: DocType;
  domain: string;
  isIndex: boolean;
  mtime: number;
  size: number;
  contentHash: string;
  links: string[];
}
