import type { Metadata } from "next";
import { preload } from "react-dom";
import { WheelView } from "@/components/pages/wheel";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.wheel") };
}

export default function Page() {
  // Жанри знадобляться одразу після запуску скриптів: браузер бере їх паралельно зі скриптами.
  preload("/v1/genres", { as: "fetch", crossOrigin: "use-credentials" });
  return <WheelView />;
}
