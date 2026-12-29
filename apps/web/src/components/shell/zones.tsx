"use client";
/** Перемикач зон: угорі бічної панелі на комп'ютері й нижньою смугою на телефоні. */
import { Library } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { zoneItems, zoneNav } from "@/lib/nav";
import { rememberPlace, type SiteZone, under, usePlaces, useSiteZone, ZONE_HOME } from "@/lib/site-zones";

/** Пам'ятає, де людина зупинилася в кожній зоні. */
export function useZoneMemory(pathname: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: запам'ятовуємо на кожен перехід
  useEffect(rememberPlace, [pathname]);
}

/**
 * Куди веде зона: в іншу — туди, де людина зупинилася, у свою — на її початок (а якщо вона вже там — угору
 * сторінки). Так само поводяться нижні вкладки в застосунках телефона.
 */
function useZoneLink(current: SiteZone | null) {
  const pathname = usePathname();
  const last = usePlaces((s) => s.last);
  return (zone: SiteZone) => ({
    href: zone === current ? ZONE_HOME[zone] : (last[zone] ?? ZONE_HOME[zone]),
    onClick: () => {
      rememberPlace();
      if (pathname === ZONE_HOME[zone])
        document.getElementById("main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    },
  });
}

export function ZoneSwitch() {
  const t = useT();
  const zone = useSiteZone(usePathname());
  const link = useZoneLink(zone);
  return (
    <nav aria-label={t("zones.label")} className="shrink-0 px-3 pb-3 rail:px-1.5 rail:pb-2">
      <ul className="grid grid-cols-4 gap-1 @max-[15.5rem]/side:grid-cols-2 rail:grid-cols-1 low:rail:grid-cols-2 low:rail:gap-0.5">
        {zoneNav(t).map((z) => {
          const active = z.zone === zone;
          return (
            <li key={z.zone} data-zone={z.zone}>
              <Link
                {...link(z.zone)}
                aria-current={active || undefined}
                title={z.label}
                className={cn(
                  "zone-tab flex h-[58px] flex-col items-center justify-center gap-1 rounded-xl text-[11.5px] font-semibold tracking-tight transition-colors duration-150",
                  "@max-[15.5rem]/side:h-10 @max-[15.5rem]/side:flex-row @max-[15.5rem]/side:gap-1.5 rail:h-[52px] rail:flex-col rail:gap-0.5 rail:text-[10px] low:rail:h-8",
                  active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2/70 hover:text-fg",
                )}
              >
                <z.icon className="size-[21px] shrink-0 rail:size-5" strokeWidth={active ? 2.3 : 1.8} />
                <span className="max-w-full truncate low:rail:sr-only">{z.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Нижня смуга телефона: чотири зони й «Моє». Пошук — угорі. */
export function MobileNav() {
  const t = useT();
  const pathname = usePathname();
  const mine = under(pathname, "/library") || under(pathname, "/collection");
  const zone = useSiteZone(pathname);
  const current = mine ? null : zone;
  const link = useZoneLink(current);
  const items = [
    ...zoneNav(t).map((z) => ({ ...z, ...link(z.zone), active: z.zone === current })),
    {
      zone: "listen",
      href: "/library",
      onClick: rememberPlace,
      label: t("zones.mine"),
      icon: Library,
      active: mine,
    },
  ];
  return (
    <nav
      aria-label={t("zones.label")}
      className="safe-bottom grid grid-cols-5 border-t border-line/60 bg-bg/85 pt-1.5 backdrop-blur-xl backdrop-saturate-150"
    >
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          onClick={item.onClick}
          data-zone={item.zone}
          aria-current={item.active || undefined}
          className={cn(
            "relative flex min-w-0 flex-col items-center gap-0.5 pb-1.5 text-[11px] font-medium transition-colors max-[359px]:text-[10.5px] max-[359px]:tracking-tight",
            item.active ? "text-fg" : "text-muted",
          )}
        >
          {/* Активна зона — капсула під іконкою, як у системних навігаціях телефонів. */}
          <span
            className={cn(
              "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
              item.active && "bg-accent/15 text-accent",
            )}
          >
            <item.icon className="size-[22px]" strokeWidth={item.active ? 2.4 : 1.8} />
          </span>
          <span className="low:sr-only">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Розділи зони рядком — на телефоні, де бічної панелі немає. Стоїть на стартовій сторінці зони. */
export function ZoneChips({ zone, className }: { zone: SiteZone; className?: string }) {
  const t = useT();
  return (
    <nav
      aria-label={t(`zones.${zone}`)}
      className={cn("no-scrollbar flex gap-2 overflow-x-auto px-4 sm:px-6 md:hidden", className)}
    >
      {zoneItems(t, zone)
        .slice(1)
        .map((x) => (
          <Link
            key={x.href}
            href={x.href}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface-2 px-4 text-[14px] font-semibold whitespace-nowrap active:bg-surface-3"
          >
            <x.icon className="size-[17px] text-accent" strokeWidth={2} aria-hidden />
            {x.label}
          </Link>
        ))}
    </nav>
  );
}
