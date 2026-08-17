import TwoPane from "@/components/TwoPane";

interface Props {
  searchParams: Promise<{ doc?: string }>;
}

export default async function HomePage({ searchParams }: Props) {
  const { doc } = await searchParams;
  return (
    <main className="h-screen overflow-hidden">
      <TwoPane initialDoc={doc ?? null} />
    </main>
  );
}
