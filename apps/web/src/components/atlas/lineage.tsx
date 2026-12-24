"use client";
/**
 * Родовід жанру. Обираєш жанр: ліворуч ті, у кого він учився, праворуч ті, хто вчився в нього. На кожному
 * зв'язку написано, що саме взято; нижче — доказ: дві пісні, які можна ввімкнути одну за одною.
 */
import { ArrowDown, ArrowRight, ExternalLink, Play } from "lucide-react";
import Image from "next/image";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAtlas } from "@/atlas/hooks";
import type { Song } from "@/atlas/lineage";
import type { AtlasLink } from "@/atlas/locale";
import { findExample } from "@/atlas/play";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { playerStore } from "@/player/store";
import { SongButton } from "./song-button";

const keyOf = (l: AtlasLink) => `${l.from}>${l.to}`;
/** Спершу корені: без них жанру не було б. */
const WEIGHT = { root: 0, mutual: 1, loan: 2 };
const byWeight = (a: AtlasLink, b: AtlasLink) => WEIGHT[a.kind] - WEIGHT[b.kind];
const hue = (h: number) => ({ "--h": h }) as CSSProperties;

export function Lineage({ initial = "hip-hop", fixed = false }: { initial?: string; fixed?: boolean }) {
  const t = useT();
  const { families, familyBySlug, relations, photos } = useAtlas();
  const [slug, setSlug] = useState(initial);
  const parents = useMemo(() => relations.filter((r) => r.to === slug).sort(byWeight), [relations, slug]);
  const heirs = useMemo(() => relations.filter((r) => r.from === slug).sort(byWeight), [relations, slug]);
  const all = [...parents, ...heirs];
  const [picked, setPicked] = useState<string | null>(null);
  const active = all.find((l) => keyOf(l) === picked) ?? all[0];
  const family = familyBySlug(slug);
  const proof = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);

  // Обраний жанр має бути видно в стрічці, навіть якщо сюди перейшли зі зв'язку, а не з неї.
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагуємо саме на зміну жанру
  useEffect(() => {
    const box = chips.current;
    const chip = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (box && chip)
      box.scrollTo({
        left: chip.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2,
        behavior: "smooth",
      });
  }, [slug]);

  if (!family || !active) return null;
  const go = (next: string) => {
    setSlug(next);
    setPicked(null);
  };
  const pick = (l: AtlasLink) => {
    setPicked(keyOf(l));
    // На телефоні доказ під списком: підводимо до нього, інакше дотик нічого не змінює на екрані.
    if (matchMedia("(max-width: 1023px)").matches)
      requestAnimationFrame(() => proof.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  return (
    <div>
      {fixed ? null : (
        <div
          ref={chips}
          role="radiogroup"
          aria-label={t("atlas.pickGenre")}
          className="no-scrollbar relative -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {families.map((f) => (
            <button
              key={f.slug}
              type="button"
              role="radio"
              aria-checked={f.slug === slug}
              onClick={() => go(f.slug)}
              className={cn(
                "atlas-hue flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-150",
                f.slug === slug
                  ? "border-[var(--c)] bg-[var(--c-soft)] text-fg"
                  : "border-line text-muted hover:border-line-strong hover:text-fg",
              )}
              style={hue(f.hue)}
            >
              <span className="size-2 rounded-full bg-[var(--c)]" aria-hidden />
              {f.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid items-stretch gap-y-3 lg:grid-cols-[minmax(0,1fr)_72px_minmax(200px,260px)_72px_minmax(0,1fr)]">
        <Side
          title={t("atlas.grewFrom")}
          empty={t("atlas.noParents")}
          links={parents}
          side="from"
          active={active}
          onPick={pick}
        />
        <Wires links={parents} active={active} side="from" self={family.hue} />
        <div
          className="atlas-hue flex flex-col items-center justify-center py-1 text-center"
          style={hue(family.hue)}
        >
          <ArrowDown className="mb-3 size-5 text-subtle lg:hidden" aria-hidden />
          <div className="relative aspect-square w-40 overflow-hidden rounded-full ring-4 ring-[var(--c)] lg:w-full">
            <Image src={photos[family.photos[0]].src} alt="" fill sizes="260px" className="object-cover" />
            <div className="absolute inset-0 bg-black/45" />
            <div className="serif-title absolute inset-0 flex items-center justify-center p-4 text-[22px] leading-tight text-balance text-white lg:text-[30px]">
              {family.name}
            </div>
          </div>
          <ArrowDown className="mt-3 size-5 text-subtle lg:hidden" aria-hidden />
        </div>
        <Wires links={heirs} active={active} side="to" self={family.hue} />
        <Side
          title={t("atlas.influenced")}
          empty={t("atlas.noHeirs")}
          links={heirs}
          side="to"
          active={active}
          onPick={pick}
        />
      </div>

      <div ref={proof} className="mt-6 scroll-mt-24">
        <Proof key={keyOf(active)} link={active} current={slug} onGo={fixed ? undefined : go} />
      </div>
    </div>
  );
}

function Side({
  title,
  empty,
  links,
  side,
  active,
  onPick,
}: {
  title: string;
  empty: string;
  links: AtlasLink[];
  side: "from" | "to";
  active: AtlasLink;
  onPick: (l: AtlasLink) => void;
}) {
  const { familyBySlug } = useAtlas();
  const t = useT();
  return (
    <section className="flex flex-col" aria-label={title}>
      <h3 className={cn("mb-2 text-[14px] font-semibold text-muted", side === "from" && "lg:text-right")}>
        {title}
      </h3>
      {links.length === 0 ? (
        <p
          className={cn(
            "flex flex-1 items-center text-[14px] text-subtle",
            side === "from" && "lg:justify-end lg:text-right",
          )}
        >
          {empty}
        </p>
      ) : (
        <ul className="grid flex-1 auto-rows-fr gap-2">
          {links.map((l) => {
            const f = familyBySlug(side === "from" ? l.from : l.to);
            if (!f) return null;
            const on = l === active;
            return (
              <li key={keyOf(l)} className="flex">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(l)}
                  className={cn(
                    "atlas-hue flex w-full flex-col justify-center rounded-2xl border px-4 py-3 text-left transition-colors duration-150",
                    side === "from" && "lg:items-end lg:text-right",
                    on
                      ? "border-[var(--c)] bg-[var(--c-soft)]"
                      : "border-line/70 hover:border-line-strong hover:bg-surface-1",
                  )}
                  style={hue(f.hue)}
                >
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[16px] font-semibold text-fg">{f.name}</span>
                    <span className="text-[12.5px] font-medium text-[var(--c)]">
                      {t(`atlas.kind_${l.kind}`)}
                    </span>
                  </span>
                  <span className="mt-0.5 text-[13.5px] leading-snug text-muted">{l.took}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Лінії від карток до кола. Картки однакової висоти, тож кінці ліній рахуються без вимірювань. */
function Wires({
  links,
  active,
  side,
  self,
}: {
  links: AtlasLink[];
  active: AtlasLink;
  side: "from" | "to";
  self: number;
}) {
  const { familyBySlug } = useAtlas();
  if (links.length === 0) return <div className="hidden lg:block" />;
  return (
    <div className="relative hidden pt-[29px] lg:block" aria-hidden>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="size-full overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        {links.map((l, i) => {
          const y = ((i + 0.5) / links.length) * 100;
          const d = side === "from" ? `M0 ${y} C55 ${y} 45 50 100 50` : `M0 50 C55 50 45 ${y} 100 ${y}`;
          const on = l === active;
          const h = familyBySlug(side === "from" ? l.from : l.to)?.hue ?? self;
          return (
            <path
              key={keyOf(l)}
              d={d}
              pathLength={1}
              vectorEffect="non-scaling-stroke"
              className={cn(
                "transition-[stroke-width,opacity] duration-200",
                on ? "opacity-100" : "opacity-35",
              )}
              stroke={`oklch(0.74 0.15 ${h})`}
              strokeWidth={on ? 3.5 : 1.5}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </div>
  );
}

function Proof({
  link,
  current,
  onGo,
}: {
  link: AtlasLink;
  current: string;
  onGo?: ((slug: string) => void) | undefined;
}) {
  const t = useT();
  const { familyBySlug } = useAtlas();
  const from = familyBySlug(link.from);
  const to = familyBySlug(link.to);
  const [busy, setBusy] = useState(false);
  if (!from || !to) return null;
  const other = link.from === current ? to : from;
  const playBoth = async () => {
    if (!link.before) return;
    setBusy(true);
    try {
      const found = await Promise.all([findExample(link.before), findExample(link.after)]);
      const list = found.filter((x) => x !== null);
      if (list.length < 2) toast(t("atlas.pairMissing"));
      if (list.length)
        playerStore.getState().playContext(list, 0, { type: "genre", name: `${from.name} → ${to.name}` });
    } catch {
      toast(t("atlas.playFailed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="animate-fade-in rounded-3xl bg-surface-1 p-5 sm:p-7" aria-live="polite">
      <h3 className="serif-title flex flex-wrap items-center gap-x-3 text-[22px] leading-tight sm:text-[28px]">
        {from.name}
        <ArrowRight className="size-5 text-subtle" aria-label={t("atlas.gaveTo")} />
        {to.name}
      </h3>
      <p className="mt-2 max-w-[70ch] text-[15.5px] leading-relaxed text-pretty text-fg-2">{link.proof}</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {link.before ? (
          <SongLine song={link.before} label={t("atlas.before")} hue={from.hue} context={from.name} />
        ) : null}
        <SongLine song={link.after} label={t("atlas.after")} hue={to.hue} context={to.name} />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        {link.before ? (
          <Button variant="accent" onClick={playBoth} loading={busy}>
            <Play className="size-4" fill="currentColor" /> {t("atlas.hearBoth")}
          </Button>
        ) : null}
        {onGo ? (
          <button
            type="button"
            onClick={() => onGo(other.slug)}
            className="text-[14px] font-semibold text-muted hover:text-fg"
          >
            {t("atlas.showLinksOf", { family: other.name })}
          </button>
        ) : (
          <Link href={`/atlas/${other.slug}`} className="text-[14px] font-semibold text-muted hover:text-fg">
            {t("atlas.openFamily", { family: other.name })}
          </Link>
        )}
        <a
          href={link.source}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-subtle hover:text-fg"
        >
          {t("atlas.source")} <ExternalLink className="size-3.5" />
        </a>
      </div>
    </article>
  );
}

function SongLine({
  song,
  label,
  hue: h,
  context,
}: {
  song: Song;
  label: string;
  hue: number;
  context: string;
}) {
  const t = useT();
  return (
    <div className="atlas-hue flex items-center gap-3 rounded-2xl bg-surface-2/70 p-3" style={hue(h)}>
      <SongButton song={song} context={context} />
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium text-[var(--c)]">
          {label}, {song.circa ? t("atlas.circa", { year: String(song.year) }) : song.year}
        </div>
        <div className="truncate text-[15px] font-semibold">{song.title}</div>
        <div className="truncate text-[13.5px] text-muted">{song.artist}</div>
      </div>
    </div>
  );
}
