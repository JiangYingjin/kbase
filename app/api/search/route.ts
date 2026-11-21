import { NextRequest, NextResponse } from "next/server";
import { getMeili, MEILI_INDEX } from "@/lib/meili";
import { getSource } from "@/lib/sources";

/** 时间衰减窗口（天）：180 天内线性衰减，更早的 boost 归零 */
const RECENCY_DAYS = 180;
/** 时间加权的相对权重（相关度分 0-1 之外的时间加成上限） */
const RECENCY_WEIGHT = 0.15;

function recencyBoost(mtime: number): number {
  const ageDays = (Date.now() - mtime) / 86_400_000;
  return Math.max(0, 1 - ageDays / RECENCY_DAYS);
}

type Hit = Record<string, unknown> & {
  mtime?: number;
  _rankingScore?: number;
};

function rerankByRecency(hits: Hit[]): Hit[] {
  return [...hits].sort((a, b) => {
    const sa = (a._rankingScore ?? 0) + RECENCY_WEIGHT * recencyBoost(a.mtime ?? 0);
    const sb = (b._rankingScore ?? 0) + RECENCY_WEIGHT * recencyBoost(b.mtime ?? 0);
    return sb - sa;
  });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") ?? "";
  const type = sp.get("type") ?? "";
  const domain = sp.get("domain") ?? "";
  const sourceParam = sp.get("source") ?? "";
  const source = sourceParam ? (getSource(sourceParam)?.name ?? sourceParam) : "";
  const sort = sp.get("sort") ?? "";
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "30")));
  const page = Math.max(1, Number(sp.get("page") ?? "1"));

  const filters: string[] = [];
  if (type) filters.push(`type = "${type}"`);
  if (domain) filters.push(`domain = "${domain}"`);
  if (source) filters.push(`source = "${source}"`);

  // 搜索模式：取更大池做相关度+时间综合重排；浏览模式（空查询/显式 sort）：纯时间排序
  const poolLimit = q.trim() && !sort ? Math.min(100, Math.max(limit, 50)) : limit;

  const r = await getMeili().index(MEILI_INDEX).search(q, {
    limit: poolLimit,
    offset: (page - 1) * poolLimit,
    sort: sort ? [sort] : undefined,
    filter: filters.length > 0 ? filters.join(" AND ") : undefined,
    attributesToHighlight: ["title", "description"],
    highlightPreTag: "<mark>",
    highlightPostTag: "</mark>",
    showRankingScore: q.trim() && !sort ? true : undefined,
  });

  let hits = r.hits;
  if (q.trim() && !sort) {
    hits = rerankByRecency(hits as Hit[]).slice(0, limit);
  }

  return NextResponse.json({
    hits,
    total: r.estimatedTotalHits,
    timeMs: r.processingTimeMs,
  });
}
