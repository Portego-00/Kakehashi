import { NextResponse } from "next/server";
import {
  IMMERSION_KIT_API_BASE,
  immersionKitSearch,
  type ImmersionKitIndexMeta,
  type ImmersionKitSearchPayload,
} from "@/features/study/immersion-kit";

let indexMetaPromise: Promise<ImmersionKitIndexMeta> | null = null;

function getIndexMeta() {
  indexMetaPromise ??= fetch(`${IMMERSION_KIT_API_BASE}/index_meta`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12_000), next: { revalidate: 86_400 } })
    .then(async (response) => {
      if (!response.ok) throw new Error(`ImmersionKit index returned ${response.status}.`);
      const payload = await response.json() as { data?: ImmersionKitIndexMeta };
      if (!payload.data || !Object.keys(payload.data).length) throw new Error("ImmersionKit index was empty.");
      return payload.data;
    })
    .catch(() => {
      indexMetaPromise = null;
      return {};
    });
  return indexMetaPromise;
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { query?: unknown; sources?: unknown };
    if (typeof body.query !== "string" || !body.query.trim() || body.query.length > 16) return NextResponse.json({ error: "Invalid query." }, { status: 400 });
    const sourceValues = Array.isArray(body.sources) ? body.sources.filter((value): value is string => typeof value === "string").slice(0, 100) : [];
    if (sourceValues.includes("!")) return NextResponse.json({ example: null });
    const search = immersionKitSearch(body.query, sourceValues);
    if (!search.term) return NextResponse.json({ examples: [], example: null });
    const [response, indexMeta] = await Promise.all([fetch(search.url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12_000), cache: "no-store" }), getIndexMeta()]);
    if (!response.ok) {
      const rateLimited = response.status === 429;
      const retryAfter = response.headers.get("Retry-After");
      return NextResponse.json(
        { error: `ImmersionKit returned ${response.status}.` },
        { status: rateLimited ? 429 : 502, headers: rateLimited && retryAfter ? { "Retry-After": retryAfter } : undefined },
      );
    }
    const payload = await response.json() as ImmersionKitSearchPayload;
    const examples = search.buildExamples(payload.examples, indexMeta);
    return NextResponse.json({ examples, example: examples[0] ?? null });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Immersion lookup failed." }, { status: 502 });
  }
}
