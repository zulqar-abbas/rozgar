import { fromQuery } from "../../src/core/filters";
import { checkedOn, CORS, reply, search, today, unavailable } from "../_shared";

const whole = (value: string | null, fallback: number, max: number): number => {
  const n = value === null ? fallback : Number(value);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
};

/** GET /api/search. Takes the same query string as the site's address bar, plus `limit` and `offset`. Described in /openapi.json. */
export const onRequestGet = ({ request }: { request: Request }): Response => {
  try {
    const params = new URL(request.url).searchParams;
    const { jobs: found, best, read, notes } = search.find(fromQuery(params), today());
    const offset = whole(params.get("offset"), 0, 100_000);
    const limit = Math.max(1, whole(params.get("limit"), 20, 50));
    return reply(200, { data: { total: found.length, bestMatches: best, readAs: read.map((r) => r.label), notes, offset, limit, checkedOn, jobs: found.slice(offset, offset + limit) } });
  } catch (error) {
    return unavailable("search", error);
  }
};

export const onRequestOptions = (): Response => new Response(null, { status: 204, headers: CORS });
