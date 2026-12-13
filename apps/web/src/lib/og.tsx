/**
 * Картки прев'ю посилань (Open Graph, 1200×630) у стилі «Нічна полиця»: велика обкладинка, назва шрифтом
 * Fixel Display, підпис і рік — як етикетка на конверті. Однакові для Telegram, Discord, X, Viber.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteUrl } from "./site";

export const OG_SIZE = { width: 1200, height: 630 };

/** Кольори теми «Опівніч» (див. @musicdb/tokens). */
export const c = {
  bg: "#181614",
  surface: "#1e1b19",
  line: "#312d2a",
  text: "#f0ece5",
  text2: "#d6d1ca",
  muted: "#9f9a95",
  accent: "#edb24d",
};

export const SANS = "Fixel Text";
export const SERIF = "Fixel Display";

const OWL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M6 6.5 10.5 9a9.5 9.5 0 0 1 11 0L26 6.5V18a10 10 0 0 1-20 0V6.5Z" fill="#F0ECE5"/><circle cx="12" cy="15.5" r="4.2" fill="#181614"/><circle cx="20" cy="15.5" r="4.2" fill="#181614"/><circle cx="12.6" cy="15.2" r="1.6" fill="#EDB24D"/><circle cx="20.6" cy="15.2" r="1.6" fill="#EDB24D"/><path d="M16 19.2 14.6 21.6h2.8L16 19.2Z" fill="#181614"/></svg>`;
export const owlSrc = `data:image/svg+xml;base64,${Buffer.from(OWL).toString("base64")}`;

// process.cwd() — тека застосунку Next (apps/web); файли включені в збірку через outputFileTracingIncludes.
// Шрифти — Fixel (MacPaw, OFL), урізані до латиниці й кирилиці, щоб функція була легкою.
const fontDir = join(process.cwd(), "assets", "og");
let fontsPromise: Promise<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]> | null = null;
export function fonts() {
  fontsPromise ??= Promise.all(
    (
      [
        [SANS, 400, "FixelText-Regular.ttf"],
        [SANS, 600, "FixelText-SemiBold.ttf"],
        [SERIF, 700, "FixelDisplay-Bold.ttf"],
      ] as const
    ).map(async ([name, weight, file]) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(fontDir, file)),
    })),
  );
  return fontsPromise;
}

/**
 * Завантажує зображення заздалегідь (з тайм-аутом) і вбудовує як data URI: якщо CDN обкладинок недоступний,
 * картка все одно згенерується — просто з порожнім конвертом.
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
  /** Тип сторінки: «Пісня», «Альбом»… — перше слово рядка під назвою. */
  kicker: string;
  title: string;
  subtitle?: string | null;
  /** Рядок дрібніше: рік, кількість пісень, жанри. */
  meta?: string | null;
  image?: string | null;
  /** Кругле фото (виконавці, люди) замість квадратного конверта. */
  round?: boolean;
};

export async function ogImage(card: OgCard) {
  const [img, fontList] = await Promise.all([inlineImage(card.image), fonts()]);
  const title = clip(card.title, 70);
  const titleSize = title.length > 48 ? 56 : title.length > 30 ? 68 : title.length > 16 ? 84 : 104;
  const cover = 470;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 56,
        padding: "0 72px 0 80px",
        background: c.bg,
        fontFamily: SANS,
        color: c.text,
      }}
    >
      {img ? (
        <img
          src={img}
          alt=""
          width={cover}
          height={cover}
          style={{ width: cover, height: cover, objectFit: "cover", borderRadius: card.round ? 9999 : 4 }}
        />
      ) : (
        <div
          style={{
            width: cover,
            height: cover,
            borderRadius: card.round ? 9999 : 4,
            background: c.surface,
            border: `2px solid ${c.line}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <img src={owlSrc} alt="" width={160} height={160} />
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          height: cover,
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontFamily: SERIF,
              fontWeight: 700,
              fontSize: titleSize,
              lineHeight: 1,
              letterSpacing: -2,
              display: "block",
              lineClamp: 3,
            }}
          >
            {title}
          </div>
          {card.subtitle ? (
            <div style={{ fontSize: 34, color: c.text2, marginTop: 22, display: "flex" }}>
              {clip(card.subtitle, 48)}
            </div>
          ) : null}
          <div style={{ fontSize: 26, color: c.muted, marginTop: 12, display: "flex" }}>
            {[card.kicker, card.meta].filter(Boolean).join(", ")}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <img src={owlSrc} alt="" width={40} height={40} />
          <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 30 }}>N'Owl</div>
          <div style={{ fontSize: 24, color: c.muted, marginLeft: 4 }}>nowl.pp.ua</div>
        </div>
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
        justifyContent: "space-between",
        padding: "72px 80px",
        background: c.bg,
        fontFamily: SANS,
        color: c.text,
      }}
    >
      <img src={owlSrc} alt="" width={96} height={96} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 150, lineHeight: 0.9, letterSpacing: -4 }}
        >
          N'Owl
        </div>
        <div style={{ fontSize: 38, color: c.text2, marginTop: 28, maxWidth: 900, display: "flex" }}>
          Музика, незалежні артисти й люди зі схожим смаком
        </div>
      </div>
    </div>,
    { ...OG_SIZE, fonts: fontList },
  );
}
