import SearchBox from "@/components/SearchBox";

export default function HomePage() {
  return (
    <main className="min-h-screen px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900 tracking-wide">
            Cursor Search
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            .cursor 知识库搜索引擎 · docs / rules / skills / scripts
          </p>
        </div>
        <SearchBox />
      </div>
    </main>
  );
}
