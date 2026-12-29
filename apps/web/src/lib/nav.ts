import type { Translate } from "@musicdb/i18n/core";
import {
  AudioLines,
  Blend,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  CirclePlay,
  Clock3,
  Compass,
  Disc3,
  Drum,
  FerrisWheel,
  Gamepad2,
  Guitar,
  Headphones,
  Home,
  Hourglass,
  LayoutGrid,
  Lightbulb,
  type LucideIcon,
  Map as MapIcon,
  Mic2,
  Shapes,
  Sparkles,
  Swords,
  Table2,
  Ticket,
  Trophy,
  Users,
} from "lucide-react";
import { type SiteZone, under, ZONE_HOME, ZONES } from "./site-zones";

export type NavItem = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

const ZONE_ICON: Record<SiteZone, LucideIcon> = {
  listen: Headphones,
  play: Gamepad2,
  events: Ticket,
  learn: Lightbulb,
};

/** Чотири зони сайту — для перемикача в бічній панелі й нижньої смуги на телефоні. */
export const zoneNav = (t: Translate) =>
  ZONES.map((zone) => ({ zone, home: ZONE_HOME[zone], label: t(`zones.${zone}`), icon: ZONE_ICON[zone] }));

/** Розділи однієї зони. Перший — її стартова сторінка. */
export function zoneItems(t: Translate, zone: SiteZone): NavItem[] {
  // Довша адреса забирає збіг у коротшої: /lab/beat — це не «Жанр на слух».
  const item = (href: string, label: string, icon: LucideIcon, except: string[] = []): NavItem => ({
    href,
    label,
    icon,
    match: (p) => (href === "/" ? p === "/" : under(p, href) && !except.some((e) => under(p, e))),
  });
  switch (zone) {
    case "listen":
      return [
        item("/", t("nav.home"), Home),
        item("/top", t("nav.top"), Trophy),
        item("/catalog", t("nav.catalog"), Table2),
        item("/artists", t("nav.artists"), Mic2),
        item("/search", t("zones.genres"), Shapes),
        item("/recommendations", t("explore.forYou"), Sparkles),
      ];
    case "play":
      return [
        item("/play", t("zones.playHome"), LayoutGrid),
        item("/daily", t("nav.daily"), CirclePlay),
        item("/quiz", t("nav.quiz"), CircleHelp),
        item("/battle", t("nav.battle"), Swords),
        item("/wheel", t("nav.wheel"), FerrisWheel),
        item("/lab", t("nav.lab"), AudioLines, ["/lab/beat"]),
        item("/lab/beat", t("lab.beatTitle"), Drum),
      ];
    case "events":
      return [
        item("/afisha", t("zones.eventsHome"), CalendarClock),
        item("/concerts", t("nav.concerts"), Guitar),
        item("/releases", t("releases.newTitle"), Disc3, ["/releases/upcoming", "/releases/calendar"]),
        item("/releases/upcoming", t("releases.upcomingTitle"), Hourglass),
        item("/releases/calendar", t("releases.tabCalendar"), CalendarDays),
      ];
    case "learn":
      return [
        item("/learn", t("zones.learnHome"), Compass),
        item("/atlas", t("nav.atlas"), MapIcon),
        item("/time-machine", t("nav.timeMachine"), Clock3),
        item("/taste", t("nav.taste"), Blend),
        item("/stats", t("nav.stats"), ChartColumn),
        item("/community", t("nav.community"), Users),
      ];
  }
}
