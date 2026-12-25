/** Оновлення концертів довше за решту API: афіші просять паузу між запитами, тож тут окремий ліміт часу. */
import { drainJobs, handleApiRequest } from "@musicdb/api/vercel";
import { after } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!process.env.EMBEDDED_API) return new Response("Not found", { status: 404 });
  const res = await handleApiRequest(req);
  after(drainJobs);
  return res;
}
