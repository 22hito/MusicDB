"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { families } from "@/atlas/data";
import { useLevel } from "@/atlas/hooks";
import { useT } from "@/lib/i18n";
import { Owl } from "./owl";
import { Spectrum } from "./spectrum";
import "@/atlas/atlas.css";

/** Вхід в атлас на головній: сова, пульс 14 родин і заклик зайти. */
export function AtlasTeaser() {
  const level = useLevel();
  const t = useT();
  return (
    <section className="atlas-grain relative overflow-hidden rounded-[22px] border border-line/60 bg-gradient-to-br from-surface-2 via-surface-1 to-bg p-5 sm:p-7">
      <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        <Link href="/atlas" aria-label={t("atlas.short")} className="hidden md:block">
          <Owl level={level} size={120} />
        </Link>
        <div className="min-w-0">
          <div className="font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">
            {t("atlas.kicker")}
          </div>
          <h2 className="serif-title mt-1 text-[28px] leading-tight sm:text-[36px]">{t("atlas.title")}</h2>
          <p className="mt-1.5 max-w-xl text-[14.5px] text-muted">
            {t("atlas.teaserText", { families: families.length })}
          </p>
          <div className="mt-4">
            <Spectrum compact />
          </div>
          <Link
            href="/atlas"
            className="accent-grad mt-5 inline-flex h-11 items-center gap-2 rounded-full px-6 text-[14px] font-bold"
          >
            {t("atlas.open")} <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
