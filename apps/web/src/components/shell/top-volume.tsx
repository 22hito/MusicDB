"use client";
/**
 * Гучність, яка завжди на місці — у верхній смузі (крім телефона: там вистачає кнопок на корпусі). Док плеєра з'являється лише з першою піснею, а «Пісня дня»,
 * квізи й батли грають уривки без нього, тож інакше стишити звук було б нічим.
 */
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { usePlayer } from "@/player/store";
import { Volume } from "./player-bar";

/** iPhone та iPad не дають сайтам міняти гучність: там працюють лише кнопки на корпусі. */
function useCanSetVolume() {
  const [can, setCan] = useState(true);
  useEffect(() => {
    const probe = document.createElement("audio");
    probe.volume = 0.5;
    setCan(probe.volume === 0.5);
  }, []);
  return can;
}

export function TopVolume() {
  const t = useT();
  const level = usePlayer((s) => (s.muted ? 0 : s.volume));
  const can = useCanSetVolume();
  if (!can) return null;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return (
    <>
      <Volume className="mr-1 hidden w-[136px] lg:flex" />
      <Popover.Root>
        <Popover.Trigger asChild>
          <IconButton label={t("player.volume")} tooltip={false} className="size-10 lg:hidden phone:hidden">
            <Icon className="size-5" />
          </IconButton>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            sideOffset={8}
            collisionPadding={12}
            // Фокус на кнопці «вимкнути звук» одразу показував би її підказку поверх повзунка.
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="z-50 animate-fade-in rounded-2xl bg-elevated p-3 pr-5 shadow-2xl shadow-black/50 ring-1 ring-line"
          >
            <Volume className="h-11 w-[230px] gap-2 [&_[role=slider]]:size-4 [&_[role=slider]]:opacity-100" />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
