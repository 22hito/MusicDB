"use client";
import Image from "next/image";
import type { ReactNode } from "react";
import { type PhotoId, photos } from "@/atlas/photos";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";

/** Велика плитка розділу: уся веде за посиланням, а кнопки всередині (relative z-10) — кожна у своє місце. */
export function PhotoTile({
  title,
  sub,
  href,
  photo,
  className,
  children,
}: {
  title: string;
  sub?: string;
  href: string;
  photo?: PhotoId;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "group relative isolate flex flex-col overflow-hidden rounded-3xl bg-surface-1 p-5 sm:p-6",
        photo && "text-white",
        className,
      )}
    >
      {photo ? (
        <>
          <Image
            src={photos[photo].src}
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="-z-20 object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/80 via-black/40 to-black/75" />
        </>
      ) : null}
      <h2 className="serif-title text-[24px] leading-tight sm:text-[28px]">
        <Link href={href} className="after:absolute after:inset-0 after:z-0 group-hover:underline">
          {title}
        </Link>
      </h2>
      {sub ? (
        <p className={cn("mt-1 max-w-md text-[14.5px]", photo ? "text-white/80" : "text-muted")}>{sub}</p>
      ) : null}
      {children}
    </section>
  );
}
