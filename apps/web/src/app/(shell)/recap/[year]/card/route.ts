import { ApiError } from "@musicdb/sdk";
import { recapCard } from "@/lib/recap-card";
import { getLocale, serverApi } from "@/lib/server";

export const dynamic = "force-dynamic";

/** PNG «Мій рік у N'Owl» для сторіс — для того, хто увійшов (cookie сесії). */
export async function GET(req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const tz = new URL(req.url).searchParams.get("tz") ?? undefined;
  try {
    const api = await serverApi();
    const recap = await api.me.recap({ params: { year: Number(year) }, query: tz ? { tz } : {} });
    const res = await recapCard(recap, await getLocale());
    res.headers.set("cache-control", "private, max-age=600");
    res.headers.set("content-disposition", `inline; filename="nowl-${year}.png"`);
    return res;
  } catch (err) {
    if (err instanceof ApiError) return new Response(err.message, { status: err.status });
    throw err;
  }
}
