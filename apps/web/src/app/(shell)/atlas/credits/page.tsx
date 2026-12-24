import Image from "next/image";
import { atlasFor } from "@/atlas/locale";
import Link from "@/components/ui/link";
import { pageMeta } from "@/lib/page-meta";
import { getLocale, getT } from "@/lib/server";

export const generateMetadata = pageMeta("atlas.creditsTitle");

const licenseUrl = (l: string) => {
  const m = l.match(/CC (BY(?:-SA)?) (\d\.\d)/);
  if (m?.[1] && m[2]) return `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/`;
  if (l.startsWith("Unsplash")) return "https://unsplash.com/license";
  if (l.startsWith("CC0")) return "https://creativecommons.org/publicdomain/zero/1.0/";
  return null;
};

export default async function AtlasCreditsPage() {
  const t = await getT();
  const { photos } = atlasFor(await getLocale());
  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-6">
      <Link href="/atlas" className="text-[13px] font-semibold text-muted hover:text-fg">
        ← {t("atlas.short")}
      </Link>
      <h1 className="serif-title mt-3 text-[34px] sm:text-[44px]">{t("atlas.creditsTitle")}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t("atlas.creditsText")}</p>
      <ul className="mt-8 divide-y divide-line/60">
        {Object.entries(photos).map(([id, p]) => {
          const lic = licenseUrl(p.license);
          return (
            <li key={id} className="flex items-center gap-4 py-3">
              <Image
                src={p.src}
                alt=""
                width={96}
                height={64}
                className="h-16 w-24 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 text-[14px]">
                <div className="font-semibold">{p.alt}</div>
                <div className="truncate text-[13px] text-muted">
                  {p.author || t("atlas.authorOnPage")} ·{" "}
                  {lic ? (
                    <a href={lic} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                      {p.license}
                    </a>
                  ) : (
                    p.license
                  )}{" "}
                  ·{" "}
                  <a
                    href={p.source}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2"
                  >
                    {p.source.includes("unsplash") ? "Unsplash" : "Wikimedia Commons"}
                  </a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
