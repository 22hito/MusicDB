"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { families } from "@/atlas/data";
import { useLevel } from "@/atlas/hooks";
import { Owl } from "./owl";
import { Spectrum } from "./spectrum";
import "@/atlas/atlas.css";

/** Вхід в атлас на головній: сова, пульс 14 родин і заклик зайти. */
export function AtlasTeaser() {
  const level = useLevel();
  return (
    <section className="atlas-grain relative overflow-hidden rounded-[22px] border border-line/60 bg-gradient-to-br from-surface-2 via-surface-1 to-bg p-5 sm:p-7">
      <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        <Link href="/atlas" aria-label="Атлас жанрів" className="hidden md:block">
          <Owl level={level} size={120} />
        </Link>
        <div className="min-w-0">
          <div className="font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">Новий розділ</div>
          <h2 className="serif-title mt-1 text-[28px] leading-tight sm:text-[36px]">Атлас музичних жанрів</h2>
          <p className="mt-1.5 max-w-xl text-[14.5px] text-muted">
            {families.length} родин, піджанри й приклади з поясненнями від «зовсім не знаю термінів» до
            експертного рівня. Кожна смуга нижче б'ється в темпі свого жанру.
          </p>
          <div className="mt-4">
            <Spectrum compact />
          </div>
          <Link
            href="/atlas"
            className="accent-grad mt-5 inline-flex h-11 items-center gap-2 rounded-full px-6 text-[14px] font-bold"
          >
            Відкрити атлас <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
