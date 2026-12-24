"use client";
import Image from "next/image";
import type { CSSProperties } from "react";
import type { Family } from "@/atlas/data";
import { useAtlas } from "@/atlas/hooks";
import Link from "@/components/ui/link";
import { ViewTransition } from "@/components/ui/view-transition";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/** Плитка родини: підсвітка йде за курсором, кільце б'є в темпі жанру. */
export function FamilyCard({ family, wide }: { family: Family; wide?: boolean }) {
  const t = useT();
  const photo = useAtlas().photos[family.photos[0]];
  return (
    <Link
      href={`/atlas/${family.slug}`}
      transitionTypes={["nav-forward"]}
      className={cn("atlas-hue group relative block sm:h-full", wide && "col-span-2")}
      style={{ "--h": family.hue, "--bpm": family.pulse || 60 } as CSSProperties}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
        e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
      }}
    >
      <div
        className={cn(
          "atlas-grain @container relative overflow-hidden rounded-[22px] bg-surface-2",
          wide ? "aspect-[16/10] sm:aspect-auto sm:h-full" : "aspect-[3/4] sm:aspect-auto sm:h-full",
        )}
      >
        <ViewTransition name={`atlas-photo-${family.slug}`} share="atlas-morph" default="none">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes={wide ? "(min-width: 640px) 66vw, 100vw" : "(min-width: 1024px) 33vw, 50vw"}
            className="object-cover"
          />
        </ViewTransition>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="spotlight absolute inset-0" />

        <div className={cn("absolute inset-x-0 bottom-0", wide ? "p-4 sm:p-5" : "p-3.5 sm:p-5")}>
          <ViewTransition name={`atlas-title-${family.slug}`} share="atlas-text" default="none">
            <h3
              className={cn(
                "serif-title leading-[1.05] text-balance hyphens-auto text-white sm:text-[min(34px,11.5cqw)]",
                wide ? "text-[28px]" : "text-[min(21px,12.5cqw)]",
              )}
            >
              {family.name}
            </h3>
          </ViewTransition>
          <p className={cn("mt-1.5 max-w-sm text-[14.5px] text-white/85", !wide && "hidden sm:block")}>
            {family.tagline}
          </p>
          <p
            className={cn(
              "mt-3 items-center gap-2 text-[13px] text-white/70",
              wide ? "flex" : "hidden sm:flex",
            )}
          >
            <span
              className="pulse-ring inline-block size-2 shrink-0 rounded-full"
              style={{ background: "var(--c)" }}
              aria-hidden
            />
            <span className="line-clamp-2">
              {family.subgenres
                .slice(0, wide ? 6 : 3)
                .map((s) => s.name)
                .join(", ")}
              {family.subgenres.length > (wide ? 6 : 3)
                ? ` ${t("atlas.andMore", { count: family.subgenres.length - (wide ? 6 : 3) })}`
                : ""}
            </span>
          </p>
        </div>
      </div>
    </Link>
  );
}

/** Сітка з ритмом: кожна п'ята плитка й остання — широкі, тож ряди виходять повними. */
export function FamilyGrid() {
  const { families } = useAtlas();
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 sm:auto-rows-[400px] sm:grid-cols-2 lg:auto-rows-[440px] lg:grid-cols-3 ultra:grid-cols-5">
      {families.map((f, i) => (
        <FamilyCard key={f.slug} family={f} wide={i % 5 === 0 || i === families.length - 1} />
      ))}
    </div>
  );
}
