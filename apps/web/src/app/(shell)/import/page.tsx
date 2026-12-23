import type { Metadata } from "next";
import { ImportView } from "@/components/pages/import";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("importer.title");
  const description = t("meta.importText");
  return { title, description, openGraph: { title, description } };
}

export default function Page() {
  return <ImportView />;
}
