import { HomeView } from "@/components/pages/home";
import { serverApi } from "@/lib/server";

export default async function HomePage() {
  // З cookie — тож для того, хто увійшов, полиці персональні. Якщо API недоступне, сторінка все одно
  // відкриється й довантажить полиці в браузері.
  const initial = await (await serverApi()).discover.home().catch(() => undefined);
  return <HomeView initial={initial} />;
}
