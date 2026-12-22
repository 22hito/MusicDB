"use client";
import { useRouter } from "next/navigation";
import { type CSSProperties, useMemo, useState } from "react";
import { familyColor } from "@/atlas/data";
import { useAtlas, useCalm, useInView } from "@/atlas/hooks";
import { useT } from "@/lib/i18n";

/** Розміщення родин: зліва — старші традиції, праворуч — молодші; по вертикалі — «гілки». */
const POS: Record<string, [number, number]> = {
  classical: [92, 96],
  world: [86, 452],
  latin: [190, 352],
  blues: [214, 196],
  "country-folk": [262, 470],
  jazz: [356, 116],
  "soul-funk": [430, 292],
  rock: [404, 446],
  experimental: [520, 52],
  reggae: [556, 486],
  metal: [576, 372],
  "hip-hop": [636, 226],
  electronic: [716, 108],
  pop: [728, 330],
};

function curve(a: [number, number], b: [number, number]) {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const k = 0.16;
  return `M${x1} ${y1} Q${mx - dy * k} ${my + dx * k} ${x2} ${y2}`;
}

/**
 * Граф впливів між родинами. Ребра «малюються» під час прокрутки, по них біжать іскри від
 * джерела до спадкоємця; навколо вузлів — ореол, що пульсує в темпі жанру. Наведення на родину
 * підсвічує її зв'язки й показує, що саме вона передала далі.
 */
export function Constellation() {
  const router = useRouter();
  const calm = useCalm();
  const t = useT();
  const { families, familyBySlug, relations } = useAtlas();
  const [ref, live] = useInView<SVGSVGElement>();
  const [focus, setFocus] = useState<string | null>(null);
  const near = useMemo(() => {
    if (!focus) return new Set<string>();
    const s = new Set([focus]);
    for (const r of relations) {
      if (r.from === focus) s.add(r.to);
      if (r.to === focus) s.add(r.from);
    }
    return s;
  }, [focus, relations]);
  const focused = focus ? familyBySlug(focus) : null;
  const animate = live && !calm;

  return (
    <div>
      <svg
        ref={ref}
        viewBox="0 0 800 540"
        className="constellation w-full overflow-visible"
        data-focus={focus ?? undefined}
        data-live={animate}
        role="img"
        aria-label={t("atlas.linksAria")}
      >
        <defs>
          {relations.map((r) => {
            const a = familyBySlug(r.from);
            const b = familyBySlug(r.to);
            const pa = POS[r.from];
            const pb = POS[r.to];
            if (!a || !b || !pa || !pb) return null;
            return (
              <linearGradient
                key={`g-${r.from}-${r.to}`}
                id={`g-${r.from}-${r.to}`}
                gradientUnits="userSpaceOnUse"
                x1={pa[0]}
                y1={pa[1]}
                x2={pb[0]}
                y2={pb[1]}
              >
                <stop offset="0" stopColor={familyColor(a.hue)} />
                <stop offset="1" stopColor={familyColor(b.hue)} />
              </linearGradient>
            );
          })}
        </defs>

        <g fill="none" strokeLinecap="round">
          {relations.map((r, i) => {
            const pa = POS[r.from];
            const pb = POS[r.to];
            if (!pa || !pb) return null;
            const d = curve(pa, pb);
            const on = focus === r.from || focus === r.to;
            return (
              <g key={`${r.from}-${r.to}`}>
                <path
                  id={`e-${r.from}-${r.to}`}
                  className="edge sd-draw"
                  data-on={on}
                  d={d}
                  pathLength={1}
                  stroke={`url(#g-${r.from}-${r.to})`}
                  strokeWidth={1.6}
                  opacity={0.7}
                />
                {animate ? (
                  <circle r="2.6" fill="#fff" opacity="0.9">
                    <animateMotion
                      dur={`${3 + (i % 5) * 0.7}s`}
                      begin={`${(i * 0.43) % 3}s`}
                      repeatCount="indefinite"
                    >
                      <mpath href={`#e-${r.from}-${r.to}`} />
                    </animateMotion>
                    <animate
                      attributeName="opacity"
                      values="0;0.95;0.95;0"
                      keyTimes="0;0.15;0.85;1"
                      dur={`${3 + (i % 5) * 0.7}s`}
                      begin={`${(i * 0.43) % 3}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ) : null}
              </g>
            );
          })}
        </g>

        {families.map((f) => {
          const p = POS[f.slug];
          if (!p) return null;
          const on = near.has(f.slug);
          return (
            <g
              key={f.slug}
              className="node atlas-hue cursor-pointer outline-none"
              data-on={on}
              role="link"
              tabIndex={0}
              aria-label={f.name}
              style={{ "--h": f.hue, "--bpm": f.pulse || 60 } as CSSProperties}
              onPointerEnter={() => setFocus(f.slug)}
              onPointerLeave={() => setFocus(null)}
              onFocus={() => setFocus(f.slug)}
              onBlur={() => setFocus(null)}
              onClick={() => router.push(`/atlas/${f.slug}`, { transitionTypes: ["nav-forward"] })}
              onKeyDown={(e) => {
                if (e.key === "Enter") router.push(`/atlas/${f.slug}`, { transitionTypes: ["nav-forward"] });
              }}
            >
              <circle className="halo" cx={p[0]} cy={p[1]} r="16" fill="var(--c)" opacity="0.18" />
              <circle
                className="core"
                cx={p[0]}
                cy={p[1]}
                r="9"
                fill="var(--c)"
                stroke="var(--n-bg)"
                strokeWidth="3"
              />
              <text
                x={p[0]}
                y={p[1] + 32}
                textAnchor="middle"
                fontSize="14"
                fontWeight="600"
                fill="var(--n-text)"
                style={{
                  paintOrder: "stroke",
                  stroke: "var(--n-bg)",
                  strokeWidth: 5,
                  strokeLinejoin: "round",
                }}
              >
                {f.name.split(",")[0]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-3 min-h-[3.5rem] text-[13.5px] text-muted" aria-live="polite">
        {focused ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {relations
              .filter((r) => r.from === focused.slug || r.to === focused.slug)
              .map((r) => (
                <span key={`${r.from}-${r.to}`}>
                  <span className="font-semibold text-fg">{familyBySlug(r.from)?.name}</span> →{" "}
                  <span className="font-semibold text-fg">{familyBySlug(r.to)?.name}</span>: {r.label}
                </span>
              ))}
          </div>
        ) : (
          <span>{t("atlas.linksHint")}</span>
        )}
      </div>
    </div>
  );
}
