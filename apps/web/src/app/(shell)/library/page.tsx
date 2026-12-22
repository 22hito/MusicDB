import type { Metadata } from "next";
import { LibraryView } from "@/components/pages/collections";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("library.title") };
}

export default function LibraryPage() {
  return <LibraryView />;
}
