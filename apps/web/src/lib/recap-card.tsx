/**
 * Картинка «Мій рік у N'Owl» для сторіс (1080×1920): хвилини, виконавець року, топ-5 пісень, характер.
 */
import "server-only";
import type { YearRecap } from "@musicdb/contracts/client";
import { createTranslator, type Locale } from "@musicdb/i18n";
import { ImageResponse } from "next/og";
import { c, fonts, inlineImage, owlSrc, SANS, SERIF } from "./og";

export const STORY_SIZE = { width: 1080, height: 1920 };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export async function recapCard(r: YearRecap, locale: Locale) {
  const t = createTranslator(locale);
  const top = r.topArtists[0];
  const [artistImg, fontList, ...covers] = await Promise.all([
    inlineImage(top?.artist.imageUrl),
    fonts(),
    ...r.topTracks.slice(0, 5).map((x) => inlineImage(x.track.release?.coverUrl)),
  ]);
  const nf = new Intl.NumberFormat(locale === "uk" ? "uk-UA" : "en-US");

  const rule = { height: 2, background: c.line, width: "100%" } as const;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: c.bg,
        color: c.text,
        fontFamily: SANS,
        padding: "80px 88px 72px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <img src={owlSrc} alt="" width={56} height={56} />
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 40 }}>N'Owl</div>
      </div>
      <div
        style={{
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 112,
          lineHeight: 0.95,
          letterSpacing: -3,
          marginTop: 64,
          display: "flex",
        }}
      >
        {t("recap.title", { year: String(r.year) })}
      </div>

      <div style={{ ...rule, marginTop: 52 }} />
      <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginTop: 40 }}>
        <div
          style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 168, lineHeight: 0.85, letterSpacing: -6 }}
        >
          {nf.format(r.totals.minutes)}
        </div>
      </div>
      <div style={{ fontSize: 36, color: c.text2, marginTop: 16, display: "flex" }}>
        {t("recap.minutesTitle")}
      </div>

      {top ? <div style={{ ...rule, marginTop: 48 }} /> : null}
      {top ? (
        <div style={{ display: "flex", alignItems: "center", marginTop: 40, width: "100%" }}>
          {artistImg ? (
            <img
              src={artistImg}
              alt=""
              width={180}
              height={180}
              style={{ width: 180, height: 180, borderRadius: 9999, objectFit: "cover", marginRight: 36 }}
            />
          ) : (
            <div
              style={{ width: 180, height: 180, borderRadius: 9999, background: c.surface, marginRight: 36 }}
            />
          )}
          <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
            <div style={{ fontSize: 30, color: c.muted, display: "flex" }}>{t("recap.topArtistTitle")}</div>
            <div
              style={{
                fontFamily: SERIF,
                fontWeight: 700,
                fontSize: 68,
                lineHeight: 1,
                letterSpacing: -1.5,
                marginTop: 10,
                display: "flex",
              }}
            >
              {clip(top.artist.name, 22)}
            </div>
          </div>
        </div>
      ) : null}

      <div style={{ ...rule, marginTop: 48 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 40 }}>
        {r.topTracks.slice(0, 5).map((x, i) => (
          <div key={x.track.id} style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div
              style={{
                width: 44,
                fontFamily: SERIF,
                fontWeight: 700,
                fontSize: 44,
                color: c.text2,
                display: "flex",
              }}
            >
              {i + 1}
            </div>
            {covers[i] ? (
              <img
                src={covers[i]!}
                alt=""
                width={88}
                height={88}
                style={{ borderRadius: 3, objectFit: "cover" }}
              />
            ) : (
              <div style={{ width: 88, height: 88, borderRadius: 3, background: c.surface }} />
            )}
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ fontSize: 36, fontWeight: 600, display: "flex" }}>{clip(x.track.title, 30)}</div>
              <div style={{ fontSize: 28, color: c.muted, display: "flex" }}>
                {clip(x.track.artists.map((a) => a.name).join(", "), 40)}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column" }}>
        <div style={rule} />
        <div style={{ fontSize: 30, color: c.muted, marginTop: 36 }}>{t("recap.personaTitle")}</div>
        <div
          style={{
            fontFamily: SERIF,
            fontWeight: 700,
            fontSize: 88,
            lineHeight: 1,
            letterSpacing: -2,
            marginTop: 10,
            display: "flex",
          }}
        >
          {t(`recap.personas.${r.persona}`)}
        </div>
        <div style={{ fontSize: 28, color: c.muted, marginTop: 28, display: "flex" }}>nowl.pp.ua</div>
      </div>
    </div>,
    { ...STORY_SIZE, fonts: fontList },
  );
}
