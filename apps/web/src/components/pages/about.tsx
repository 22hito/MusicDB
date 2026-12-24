"use client";
/** «Про N'Owl»: що тут є, як встановити, звідки музика і як написати. Сюди ведуть посилання зі сторонніх сайтів. */
import { endpoints } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { Download, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useLevel } from "@/atlas/hooks";
import { Owl } from "@/components/atlas/owl";
import { openBugDialog } from "@/components/bug-dialog";
import { SiteFooter } from "@/components/shell/site-footer";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { useI18n } from "@/lib/i18n";
import { install, isIos, useInstall } from "@/lib/install";
import "@/atlas/atlas.css";

const WINDOWS_APP = "https://github.com/22hito/MusicDB/releases/latest/download/NOwl-Setup.exe";

export function AboutView() {
  const { t, locale } = useI18n();
  const level = useLevel();
  const stats = useEndpoint(endpoints.discover.stats).data;
  const inside = [
    { href: "/atlas", title: t("nav.atlas"), sub: t("about.atlasSub") },
    { href: "/daily", title: t("nav.daily"), sub: t("daily.lead") },
    { href: "/battle", title: t("nav.battle"), sub: t("explore.battleSub") },
    { href: "/releases", title: t("nav.releases"), sub: t("explore.releasesSub") },
    { href: "/wheel", title: t("nav.wheel"), sub: t("explore.wheelSub") },
    { href: "/time-machine", title: t("nav.timeMachine"), sub: t("explore.timeSub") },
  ];
  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-4 sm:px-6">
      <header className="flex flex-col-reverse items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between sm:pt-10">
        <div className="max-w-[640px]">
          <h1 className="serif-title text-[42px] leading-[1.05] text-balance sm:text-[64px]">
            {t("about.title")}
          </h1>
          <p className="mt-4 text-[17px] text-pretty text-muted sm:text-[19px]">{t("about.lead")}</p>
          {stats ? (
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-[16px] text-muted">
              {(
                [
                  [stats.tracks, t("about.songs")],
                  [stats.artists, t("about.artists")],
                  [stats.genres, t("about.genres")],
                ] as const
              ).map(([n, name]) => (
                <span key={name}>
                  <b className="text-[20px] font-bold text-fg tabular-nums">
                    {n.toLocaleString(locale === "uk" ? "uk-UA" : "en-US")}
                  </b>{" "}
                  {name}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <Owl level={level} size={220} className="max-sm:size-[130px]" />
      </header>

      <section className="mt-14">
        <h2 className="serif-title text-[28px]">{t("about.inside")}</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {inside.map((x) => (
            <li key={x.href}>
              <Link
                href={x.href}
                className="group flex flex-col gap-x-8 py-4 transition-colors hover:text-accent sm:flex-row sm:items-baseline"
              >
                <span className="font-[family-name:var(--font-cond)] text-[27px] leading-tight font-semibold sm:w-[300px] sm:shrink-0 sm:text-[32px]">
                  {x.title}
                </span>
                <span className="text-[16px] text-muted">{x.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section id="install" className="mt-14 scroll-mt-20">
        <h2 className="serif-title text-[28px]">{t("about.install")}</h2>
        <div className="mt-4 grid gap-8 sm:grid-cols-2">
          <div>
            <h3 className="text-[18px] font-bold">{t("about.phone")}</h3>
            <p className="mt-1 mb-4 max-w-md text-[15.5px] text-muted">{t("about.phoneText")}</p>
            <InstallButton />
          </div>
          <div>
            <h3 className="text-[18px] font-bold">{t("about.windows")}</h3>
            <p className="mt-1 mb-4 max-w-md text-[15.5px] text-muted">{t("about.windowsText")}</p>
            <Button asChild variant="outline" size="lg">
              <a href={WINDOWS_APP}>
                <Download className="size-5" /> {t("about.download")}
              </a>
            </Button>
          </div>
        </div>
      </section>

      <section className="mt-14 grid gap-10 sm:grid-cols-2">
        <div>
          <h2 className="serif-title text-[28px]">{t("about.sources")}</h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-pretty text-muted">
            {t("about.sourcesText")}
          </p>
        </div>
        <div>
          <h2 className="serif-title text-[28px]">{t("about.contact")}</h2>
          <p className="mt-3 text-[15.5px] text-muted">{t("about.contactText")}</p>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="mt-1 block text-[17px] font-bold break-all hover:text-accent"
          >
            {SUPPORT_EMAIL}
          </a>
          <Button variant="secondary" className="mt-5" onClick={openBugDialog}>
            {t("nav.bug")}
          </Button>
        </div>
      </section>

      <div className="mt-16">
        <SiteFooter />
      </div>
    </div>
  );
}

function InstallButton() {
  const { t } = useI18n();
  const { prompt, installed } = useInstall();
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isIos()), []);
  if (installed) return <p className="text-[15.5px] font-semibold">{t("about.installed")}</p>;
  if (prompt)
    return (
      <Button size="lg" onClick={() => void install()}>
        <Smartphone className="size-5" /> {t("about.installNow")}
      </Button>
    );
  return (
    <p className="max-w-md text-[15.5px] font-semibold">{ios ? t("about.iosHint") : t("about.menuHint")}</p>
  );
}
