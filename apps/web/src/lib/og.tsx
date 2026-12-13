/**
 * Картки прев'ю посилань (Open Graph, 1200×630) у стилі «Nocturne»: обкладинка, з-під якої висувається
 * платівка, заголовок Playfair, акцентна риска й логотип. Однакові для Telegram, Discord, X, Viber.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteUrl } from "./site";

export const OG_SIZE = { width: 1200, height: 630 };

export const c = {
  bg: "#090c14",
  surface: "#11131d",
  text: "#f1eee9",
  text2: "#c0c4cd",
  muted: "#9398a5",
  accent: "#efba64",
  accentLo: "#d38d38",
  accent2: "#b0a5f2",
  vinyl: "#05060a",
};

export const SANS = "Inter, InterCyr";
export const SERIF = "Playfair, PlayfairCyr";

const OWL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#09090D"/><path d="M6 6.5 10.5 9a9.5 9.5 0 0 1 11 0L26 6.5V18a10 10 0 0 1-20 0V6.5Z" fill="#F5B83D"/><circle cx="12" cy="15.5" r="4.2" fill="#09090D"/><circle cx="20" cy="15.5" r="4.2" fill="#09090D"/><circle cx="12.6" cy="15.2" r="1.6" fill="#F5B83D"/><circle cx="20.6" cy="15.2" r="1.6" fill="#F5B83D"/><path d="M16 19.2 14.6 21.6h2.8L16 19.2Z" fill="#09090D"/></svg>`;
export const owlSrc = `data:image/svg+xml;base64,${Buffer.from(OWL).toString("base64")}`;

// process.cwd() — тека застосунку Next (apps/web); файли включені в збірку через outputFileTracingIncludes.
const fontDir = join(process.cwd(), "assets", "og");
let fontsPromise: Promise<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]> | null = null;
export function fonts() {
  fontsPromise ??= Promise.all(
    [
      // Підмножини шрифту — окремими іменами: satori не зливає однойменні файли, а йде по списку fontFamily.
      ["Inter", 400, "inter-latin-400-normal.woff"],
      ["InterCyr", 400, "inter-cyrillic-400-normal.woff"],
      ["Inter", 600, "inter-latin-600-normal.woff"],
      ["InterCyr", 600, "inter-cyrillic-600-normal.woff"],
      ["Playfair", 600, "playfair-display-latin-600-normal.woff"],
      ["PlayfairCyr", 600, "playfair-display-cyrillic-600-normal.woff"],
    ].map(async ([name, weight, file]) => ({
      name: name as string,
      weight: weight as 400 | 600,
      style: "normal" as const,
      data: await readFile(join(fontDir, file as string)),
    })),
  );
  return fontsPromise;
}

/**
 * Завантажує зображення заздалегідь (з тайм-аутом) і вбудовує як data URI: якщо CDN обкладинок недоступний,
 * картка все одно згенерується — просто з заглушкою.
 */
export async function inlineImage(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  // Власні зображення без CDN мають відносні адреси (/v1/media/…).
  const abs = url.startsWith("/") ? `${siteUrl}${url}` : url;
  if (!/^https?:\/\//.test(abs)) return null;
  try {
    const res = await fetch(abs, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    if (!/^image\/(jpeg|png|webp|gif)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 4_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export type OgCard = {
  /** Тип сторінки дрібними капітелями: «Пісня», «Альбом»… */
  kicker: string;
  title: string;
  subtitle?: string | null;
  /** Рядок дрібніше під підзаголовком: рік, кількість пісень, жанри. */
  meta?: string | null;
  image?: string | null;
  /** Кругле фото (виконавці, люди) замість квадратного конверта з платівкою. */
  round?: boolean;
};

export async function ogImage(card: OgCard) {
  const [img, fontList] = await Promise.all([inlineImage(card.image), fonts()]);
  const title = clip(card.title, 70);
  const titleSize = title.length > 48 ? 50 : title.length > 30 ? 60 : title.length > 18 ? 72 : 88;
  const cover = 400;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: c.bg,
        position: "relative",
        fontFamily: SANS,
        color: c.text,
      }}
    >
      {/* «Сяйво» в кутках — як на шапках сторінок */}
      <div
        style={{
          position: "absolute",
          left: -200,
          top: -260,
          width: 760,
          height: 760,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(239,186,100,0.22) 0%, rgba(239,186,100,0) 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -240,
          bottom: -320,
          width: 820,
          height: 820,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(176,165,242,0.16) 0%, rgba(176,165,242,0) 65%)",
        }}
      />

      {/* Обкладинка + платівка */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          paddingLeft: 80,
          width: card.round ? 560 : 600,
          position: "relative",
        }}
      >
        {!card.round && (
          <div
            style={{
              position: "absolute",
              left: 80 + cover * 0.42,
              width: cover - 16,
              height: cover - 16,
              borderRadius: 9999,
              background: `radial-gradient(circle, ${c.accent} 0%, ${c.accent} 11%, ${c.vinyl} 12%, #15171f 30%, ${c.vinyl} 31%, #15171f 52%, ${c.vinyl} 53%, #14161d 75%, ${c.vinyl} 76%)`,
              boxShadow: "0 30px 60px rgba(0,0,0,0.5)",
            }}
          />
        )}
        {img ? (
          <img
            src={img}
            alt=""
            width={cover}
            height={cover}
            style={{
              width: cover,
              height: cover,
              objectFit: "cover",
              borderRadius: card.round ? 9999 : 20,
              boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
              border: card.round ? `6px solid ${c.accent}` : "none",
            }}
          />
        ) : (
          <div
            style={{
              width: cover,
              height: cover,
              borderRadius: card.round ? 9999 : 20,
              background: `linear-gradient(135deg, ${c.surface} 0%, #1f2230 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
            }}
          >
            <img src={owlSrc} alt="" width={180} height={180} style={{ opacity: 0.9 }} />
          </div>
        )}
      </div>

      {/* Текст */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          flex: 1,
          paddingRight: 80,
          paddingLeft: card.round ? 40 : 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 22 }}>
          <div style={{ width: 44, height: 4, borderRadius: 4, background: c.accent }} />
          <div
            style={{
              fontSize: 24,
              fontWeight: 600,
              letterSpacing: 5,
              textTransform: "uppercase",
              color: c.accent,
            }}
          >
            {card.kicker}
          </div>
        </div>
        <div
          style={{
            fontFamily: SERIF,
            fontWeight: 600,
            fontSize: titleSize,
            lineHeight: 1.1,
            display: "block",
            lineClamp: 3,
          }}
        >
          {title}
        </div>
        {card.subtitle && (
          <div style={{ fontSize: 34, color: c.text2, marginTop: 22, display: "flex" }}>
            {clip(card.subtitle, 60)}
          </div>
        )}
        {card.meta && (
          <div style={{ fontSize: 26, color: c.muted, marginTop: 12, display: "flex" }}>
            {clip(card.meta, 70)}
          </div>
        )}
      </div>

      {/* Підпис */}
      <div
        style={{
          position: "absolute",
          right: 80,
          bottom: 48,
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <img src={owlSrc} alt="" width={44} height={44} />
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 32, color: c.text }}>N'Owl</div>
        <div style={{ fontSize: 24, color: c.muted, marginLeft: 6 }}>nowl.pp.ua</div>
      </div>
    </div>,
    { ...OG_SIZE, fonts: fontList },
  );
}

/** Картка сайту за замовчуванням (головна, розділи без власного зображення). */
export async function siteOgImage() {
  const fontList = await fonts();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: c.bg,
        position: "relative",
        fontFamily: SANS,
        color: c.text,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 300,
          top: -180,
          width: 600,
          height: 600,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(239,186,100,0.25) 0%, rgba(239,186,100,0) 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -200,
          bottom: -300,
          width: 760,
          height: 760,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(176,165,242,0.16) 0%, rgba(176,165,242,0) 65%)",
        }}
      />
      <img src={owlSrc} alt="" width={150} height={150} style={{ borderRadius: 34 }} />
      <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 112, marginTop: 28 }}>N'Owl</div>
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 10 }}>
        <div style={{ width: 40, height: 4, borderRadius: 4, background: c.accent }} />
        <div style={{ fontSize: 34, color: c.text2 }}>Музика, незалежні артисти й люди зі схожим смаком</div>
        <div style={{ width: 40, height: 4, borderRadius: 4, background: c.accent }} />
      </div>
    </div>,
    { ...OG_SIZE, fonts: fontList },
  );
}
