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
  const share =
    r.persona === "nightOwl"
      ? r.nightShare
      : r.persona === "earlyBird"
        ? r.morningShare
        : r.persona === "loyal"
          ? r.topArtistShare
          : 0;
  const nf = new Intl.NumberFormat(locale === "uk" ? "uk-UA" : "en-US");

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
        padding: "110px 90px 90px",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: -260,
          top: -260,
          width: 900,
          height: 900,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(239,186,100,0.24) 0%, rgba(239,186,100,0) 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -300,
          bottom: -200,
          width: 1000,
          height: 1000,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(176,165,242,0.18) 0%, rgba(176,165,242,0) 65%)",
        }}
      />

      {/* Шапка */}
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <img src={owlSrc} alt="" width={64} height={64} />
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 44 }}>N'Owl</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 70 }}>
        <div style={{ width: 56, height: 5, borderRadius: 5, background: c.accent }} />
        <div
          style={{
            fontSize: 30,
            fontWeight: 600,
            letterSpacing: 6,
            color: c.accent,
            textTransform: "uppercase",
          }}
        >
          {t("recap.kicker")}
        </div>
      </div>
      <div
        style={{
          fontFamily: SERIF,
          fontWeight: 600,
          fontSize: 96,
          lineHeight: 1.05,
          marginTop: 18,
          display: "flex",
        }}
      >
        {t("recap.title", { year: String(r.year) })}
      </div>

      {/* Хвилини */}
      <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginTop: 56 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 150, color: c.accent, lineHeight: 1 }}>
          {nf.format(r.totals.minutes)}
        </div>
        <div style={{ fontSize: 38, color: c.text2 }}>{t("recap.minutesTitle").toLowerCase()}</div>
      </div>

      {/* Виконавець року */}
      {top ? (
        <div style={{ display: "flex", alignItems: "center", gap: 36, marginTop: 56 }}>
          {artistImg ? (
            <img
              src={artistImg}
              alt=""
              width={200}
              height={200}
              style={{ borderRadius: 9999, objectFit: "cover", border: `6px solid ${c.accent}` }}
            />
          ) : (
            <div
              style={{
                width: 200,
                height: 200,
                borderRadius: 9999,
                background: c.surface,
                border: `6px solid ${c.accent}`,
              }}
            />
          )}
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 28, color: c.muted }}>{t("recap.topArtistTitle")}</div>
            <div
              style={{
                fontFamily: SERIF,
                fontWeight: 600,
                fontSize: 64,
                lineHeight: 1.1,
                marginTop: 8,
                display: "flex",
              }}
            >
              {clip(top.artist.name, 28)}
            </div>
          </div>
        </div>
      ) : null}

      {/* Топ пісень */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 56 }}>
        {r.topTracks.slice(0, 5).map((x, i) => (
          <div key={x.track.id} style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <div
              style={{
                width: 44,
                fontFamily: SERIF,
                fontWeight: 600,
                fontSize: 48,
                color: c.accent,
                display: "flex",
              }}
            >
              {i + 1}
            </div>
            {covers[i] ? (
              <img
                src={covers[i]!}
                alt=""
                width={92}
                height={92}
                style={{ borderRadius: 12, objectFit: "cover" }}
              />
            ) : (
              <div style={{ width: 92, height: 92, borderRadius: 12, background: c.surface }} />
            )}
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ fontSize: 38, fontWeight: 600, display: "flex" }}>{clip(x.track.title, 30)}</div>
              <div style={{ fontSize: 28, color: c.muted, display: "flex" }}>
                {clip(x.track.artists.map((a) => a.name).join(", "), 40)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Характер */}
      <div
        style={{
          marginTop: "auto",
          display: "flex",
          flexDirection: "column",
          borderRadius: 36,
          border: `2px solid rgba(239,186,100,0.45)`,
          background: "rgba(17,19,29,0.85)",
          padding: "40px 48px",
        }}
      >
        <div style={{ fontSize: 28, color: c.accent, letterSpacing: 4, textTransform: "uppercase" }}>
          {t("recap.personaTitle")}
        </div>
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 70, marginTop: 10, display: "flex" }}>
          {t(`recap.personas.${r.persona}`)}
        </div>
        <div style={{ fontSize: 30, color: c.text2, marginTop: 12, lineHeight: 1.35, display: "flex" }}>
          {t(`recap.personaText.${r.persona}`, { share, count: r.totals.genres })}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 36, fontSize: 30, color: c.muted }}>
        nowl.pp.ua
      </div>
    </div>,
    { ...STORY_SIZE, fonts: await fontList },
  );
}
