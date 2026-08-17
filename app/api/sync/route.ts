import { NextResponse } from "next/server";
import { diffAndIndex } from "@/lib/index";

export async function POST() {
  const result = await diffAndIndex();
  return NextResponse.json({ ok: true, ...result });
}
