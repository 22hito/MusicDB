import { genreOfDay } from "@/atlas/today";
import { LearnView } from "@/components/pages/learn";
import { pageMeta } from "@/lib/page-meta";
import { getLocale } from "@/lib/server";
import { DEFAULT_ZONE, dayIn } from "@/lib/zone";

export const generateMetadata = pageMeta("meta.learnTitle", "meta.learnText");

export default async function LearnPage() {
  return <LearnView genre={genreOfDay(dayIn(DEFAULT_ZONE), await getLocale())} />;
}
