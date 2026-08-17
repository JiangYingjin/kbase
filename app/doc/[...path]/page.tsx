import type { Metadata } from "next";
import Link from "next/link";
import path from "node:path";
import { notFound } from "next/navigation";
import { getDocContent, safeRelPath, stripFirstH1 } from "@/lib/doc";
import { parseDocPath, isIncluded, loadSources } from "@/lib/sources";

interface Props {
  params: Promise<{ path: string[] }>;
}

function resolveDocPath(parts: string[], knownSources: string[]): string | null {
  const raw = safeRelPath(parts);
  if (!raw) return null;
  const first = parts[0] ?? "";
  if (knownSources.includes(first)) {
    return `${first}:${parts.slice(1).join("/")}`;
  }
  return `cursor:${raw}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path: parts } = await params;
  const docPath = resolveDocPath(parts, loadSources().map((s) => s.name));
  if (!docPath) return { title: "Cursor Search" };
  const { source, relPath } = parseDocPath(docPath);
  const src = loadSources().find((s) => s.name === source);
  if (!src || !isIncluded(relPath, src)) return { title: "Cursor Search" };
  const doc = await getDocContent(docPath);
  return {
    title: doc ? `${doc.parsed.title} · Cursor Search` : "Cursor Search",
  };
}

export default async function DocPage({ params }: Props) {
  const { path: parts } = await params;
  const docPath = resolveDocPath(parts, loadSources().map((s) => s.name));
  if (!docPath) notFound();
  const { source, relPath } = parseDocPath(docPath);
  const src = loadSources().find((s) => s.name === source);
  if (!src || !isIncluded(relPath, src)) notFound();

  const doc = await getDocContent(docPath);
  if (!doc) notFound();

  const { parsed } = doc;
  const breadcrumbs = relPath.split("/");
  const showToc = parsed.toc.length > 1;

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-1.5 text-xs text-gray-700 font-mono mb-4 flex-wrap">
          {breadcrumbs.map((seg, i) => {
            const href = `/doc/${source}/${breadcrumbs.slice(0, i + 1).join("/")}`;
            const isLast = i === breadcrumbs.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-gray-700">/</span>}
                {isLast ? (
                  <span className="text-gray-700">{seg}</span>
                ) : (
                  <Link href={href} className="hover:text-accent">
                    {seg}
                  </Link>
                )}
              </span>
            );
          })}
        </div>

        <div className="flex gap-8">
          <article className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 mb-1">
              {parsed.title}
            </h1>
            {parsed.description && (
              <div className="text-[13px] text-gray-600 mb-4 leading-relaxed">
                {parsed.description}
              </div>
            )}
            <div
              className="md-body mt-4"
              dangerouslySetInnerHTML={{ __html: stripFirstH1(parsed.html) }}
            />
          </article>

          {showToc && (
            <aside className="hidden lg:block w-56 shrink-0">
              <div className="sticky top-6 border-l border-edge pl-4 max-h-[calc(100vh-3rem)] overflow-y-auto">
                <div className="text-[11px] text-gray-600 mb-2 uppercase tracking-wider">
                  目录
                </div>
                {parsed.toc.map((t, i) => (
                  <a
                    key={i}
                    href={`#${t.id}`}
                    className={`block py-1 text-[12px] text-gray-700 hover:text-accent truncate ${
                      t.level > 2 ? "pl-3" : ""
                    } ${t.level > 3 ? "pl-6" : ""}`}
                  >
                    {t.text}
                  </a>
                ))}
              </div>
            </aside>
          )}
        </div>

        {parsed.links.length > 0 && (
          <div className="mt-10 pt-4 border-t border-edge">
            <div className="text-[11px] text-gray-600 mb-2 uppercase tracking-wider">
              相关文档
            </div>
            <div className="flex flex-wrap gap-2">
              {parsed.links.map((href, i) => (
                <Link
                  key={i}
                  href={href}
                  className="text-[12px] px-2.5 py-1 rounded-md bg-panel border border-edge text-gray-600 hover:text-accent hover:border-accent/40 transition-colors"
                >
                  {path.basename(href.split("#")[0] ?? href)}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
