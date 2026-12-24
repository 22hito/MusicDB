"use client";
/** Невелика фотоплитка родини жанрів — для пошуку й батлу. З href це посилання, з onClick — кнопка. */
import Image from "next/image";
import type { ReactNode } from "react";
import type { FamilyLite } from "@/atlas/family-list";
import { photos } from "@/atlas/photos";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";

const shell =
  "group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-surface-2 text-left transition-transform duration-150 active:scale-[0.98]";

export function FamilyTile({
  family,
  note,
  className,
  priority,
  ...action
}: {
  family: Pick<FamilyLite, "name" | "photos">;
  note?: ReactNode;
  className?: string;
  priority?: boolean;
} & ({ href: string } | { onClick: () => void })) {
  const photo = photos[family.photos[0]];
  const body = (
    <>
      <Image
        src={photo.src}
        alt=""
        fill
        loading={priority ? "eager" : "lazy"}
        sizes="(min-width: 1280px) 17vw, (min-width: 640px) 33vw, 50vw"
        className="object-cover transition-[filter] duration-200 group-hover:brightness-125"
      />
      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5">
        <span className="serif-title block text-[15px] leading-tight break-words hyphens-auto text-white sm:text-[18px]">
          {family.name}
        </span>
        {note ? <span className="mt-0.5 block text-[13px] text-white/75">{note}</span> : null}
      </span>
    </>
  );
  return "href" in action ? (
    <Link href={action.href} className={cn(shell, className)}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} className={cn(shell, className)}>
      {body}
    </button>
  );
}
