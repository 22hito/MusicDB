"use client";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Family } from "@/atlas/data";
import { useAtlas } from "@/atlas/hooks";
import { ViewTransition } from "@/components/ui/view-transition";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/** Плитка родини: фото «проявляється» при прокрутці, підсвітка йде за курсором, кільце б'є в темпі жанру. */
export function FamilyCard({ family, wide }: { family: Family; wide?: boolean }) {
  const t = useT();
  const photo = useAtlas().photos[family.photos[0]];
  return (
    <Link
      href={`/atlas/${family.slug}`}
      transitionTypes={["nav-forward"]}
      className={cn("atlas-hue group relative block sm:h-full", wide && "sm:col-span-2")}
      style={{ "--h": family.hue, "--bpm": family.pulse || 60 } as CSSProperties}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
        e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
      }}
    >
      <div
        className={cn(
          "develop sd-develop atlas-grain relative overflow-hidden rounded-[22px] bg-surface-2",
          wide ? "aspect-[16/10] sm:aspect-auto sm:h-full" : "aspect-[4/5] sm:aspect-auto sm:h-full",
        )}
      >
        <ViewTransition name={`atlas-photo-${family.slug}`} share="atlas-morph" default="none">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes={
              wide
                ? "(min-width: 640px) 66vw, 100vw"
                : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            }
            className="object-cover"
          />
        </ViewTransition>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="spotlight absolute inset-0" />
        <div className="develop-edge pointer-events-none absolute inset-x-0 top-0 h-[2px]" />

        <div className="absolute inset-x-0 bottom-0 p-5">
          <div className="mb-2 flex items-center gap-2 font-mono text-[11px] tracking-wide text-white/70">
            <span
              className="pulse-ring inline-block size-2 rounded-full"
              style={{ background: "var(--c)" }}
            />
            {family.pulse ? `♩ = ${family.pulse}` : t("atlas.freeTempo")} · {family.born}
          </div>
          <ViewTransition name={`atlas-title-${family.slug}`} share="atlas-text" default="none">
            <h3 className="serif-title text-[28px] leading-[1.05] text-white sm:text-[32px]">
              {family.name}
            </h3>
          </ViewTransition>
          <p className="mt-1.5 max-w-sm text-[13.5px] text-white/75">{family.tagline}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {family.subgenres.slice(0, wide ? 6 : 3).map((s) => (
              <span
                key={s.slug}
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11.5px] text-white/80 backdrop-blur"
              >
                {s.name}
              </span>
            ))}
            {family.subgenres.length > (wide ? 6 : 3) ? (
              <span className="px-1 py-0.5 text-[11.5px] text-white/60">
                +{family.subgenres.length - (wide ? 6 : 3)}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </Link>
  );
}

/** Сітка з ритмом: кожна п'ята плитка — широка, щоб сітка не виглядала як таблиця. */
export function FamilyGrid() {
  const { families } = useAtlas();
  return (
    <div className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:auto-rows-[400px] sm:grid-cols-2 lg:auto-rows-[440px] lg:grid-cols-3">
      {families.map((f, i) => (
        <FamilyCard key={f.slug} family={f} wide={i % 5 === 0} />
      ))}
    </div>
  );
}
