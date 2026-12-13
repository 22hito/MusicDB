/**
 * «Мій рік у N'Owl» у застосунку — ті самі дані й тексти, що на сайті (/v1/me/recap/:year, переклади recap.*).
 * Кадри з'являються по черзі; наприкінці — характер слухача й «Поділитися».
 */
import { endpoints, type YearRecap } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { router, useLocalSearchParams } from "expo-router";
import { Moon, Play, Share2, Sparkles, Sun } from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { playList } from "@/components/music";
import { TitledScreen } from "@/components/screen";
import { Avatar, Button, Chip, Cover, Segmented, Skeleton, Text } from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { fonts, useColors, useT } from "@/lib/theme";

const FIRST_YEAR = 2024;

function years(now = new Date()) {
  const out: number[] = [];
  for (let y = now.getFullYear(); y >= FIRST_YEAR; y--) out.push(y);
  return out;
}

export default function RecapScreen() {
  const t = useT();
  const c = useColors();
  const me = useMe();
  const params = useLocalSearchParams<{ year?: string }>();
  const all = years();
  const [year, setYear] = useState(() => {
    const p = Number(params.year);
    if (all.includes(p)) return p;
    const now = new Date();
    return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  });
  const tz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const { data, isLoading, refetch, isRefetching } = useEndpoint(
    endpoints.me.recap,
    { params: { year }, query: { tz } },
    { enabled: !!me.data },
  );
  const r = data as YearRecap | undefined;
  const title = t("recap.title", { year: String(year) });

  const switcher =
    all.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
        <Segmented
          value={String(year)}
          onChange={(v) => setYear(Number(v))}
          options={all.map((y) => ({ value: String(y), label: String(y) }))}
        />
      </ScrollView>
    ) : null;

  if (!me.isLoading && !me.data) {
    return (
      <TitledScreen pre={t("nav.recap")} accent={String(year)} sub={t("recap.sub")}>
        <View style={{ padding: 32, alignItems: "center", gap: 14 }}>
          <Text muted style={{ textAlign: "center" }}>
            {t("recap.loginHint")}
          </Text>
          <Button title={t("common.signIn")} onPress={() => router.push("/login")} />
        </View>
      </TitledScreen>
    );
  }

  const top = r?.topArtists[0];
  const hours = Math.round((r?.totals.minutes ?? 0) / 60);
  const peakMonth = r ? r.byMonth.indexOf(Math.max(...r.byMonth)) : 0;
  const maxMonth = Math.max(1, ...(r?.byMonth ?? [0]));
  const monthName = (m: number) =>
    new Intl.DateTimeFormat("uk-UA", { month: "long" }).format(new Date(Date.UTC(year, m, 15)));
  const personaShare = !r
    ? 0
    : r.persona === "nightOwl"
      ? r.nightShare
      : r.persona === "earlyBird"
        ? r.morningShare
        : r.persona === "loyal"
          ? r.topArtistShare
          : 0;

  const share = () => {
    if (!r) return;
    const text = t("recap.shareText", {
      year: String(year),
      minutes: r.totals.minutes.toLocaleString("uk-UA"),
      artist: top?.artist.name ?? "—",
    });
    void Share.share({ message: `${text} ${WEB_URL}/recap/${year}` });
  };

  return (
    <TitledScreen
      pre={t("nav.recap")}
      accent={String(year)}
      sub={t("recap.sub")}
      refreshing={isRefetching}
      onRefresh={refetch}
    >
      {switcher}
      {isLoading || !r ? (
        <Skeleton width="92%" height={260} style={{ alignSelf: "center", marginTop: 8 }} />
      ) : r.totals.plays === 0 ? (
        <Text muted style={{ textAlign: "center", padding: 32 }}>
          {t("recap.empty", { year: String(year) })}
        </Text>
      ) : (
        <View style={{ gap: 14, paddingHorizontal: 16, paddingBottom: 32 }}>
          <Frame kicker={t("recap.minutesTitle")} delay={0}>
            <Text style={{ fontFamily: fonts.serif, fontSize: 64, lineHeight: 70, color: c.accent }}>
              {r.totals.minutes.toLocaleString("uk-UA")}
            </Text>
            <Text variant="title">{t("recap.minutesHours", { hours })}</Text>
            {hours >= 24 ? (
              <Text variant="title">{t("recap.minutesDays", { count: Math.floor(hours / 24) })}</Text>
            ) : null}
            <Text muted>{t("recap.activeDays", { count: r.totals.activeDays })}</Text>
          </Frame>

          {r.firstTrack ? (
            <Frame kicker={t("recap.firstTitle")} delay={80}>
              <Pressable
                onPress={() =>
                  playList([r.firstTrack!.track], 0, { type: "profile", name: t("recap.firstTitle") })
                }
                style={styles.row}
              >
                <Cover
                  src={r.firstTrack.track.release?.coverUrl}
                  size={64}
                  seed={r.firstTrack.track.id}
                  radius={32}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="heading" numberOfLines={1}>
                    {r.firstTrack.track.title}
                  </Text>
                  <Text muted numberOfLines={1}>
                    {r.firstTrack.track.artists.map((a) => a.name).join(", ")}
                  </Text>
                </View>
              </Pressable>
            </Frame>
          ) : null}

          {top ? (
            <Frame kicker={t("recap.topArtistTitle")} delay={160}>
              <Pressable
                onPress={() => router.push({ pathname: "/artist/[id]", params: { id: top.artist.slug } })}
                style={{ alignItems: "center", gap: 10 }}
              >
                <View style={{ borderRadius: 999, borderWidth: 2, borderColor: c.accent, padding: 4 }}>
                  <Avatar src={top.artist.imageUrl} name={top.artist.name} size={132} />
                </View>
                <Text variant="display" style={{ textAlign: "center" }}>
                  {top.artist.name}
                </Text>
                <Text muted style={{ textAlign: "center" }}>
                  {t("recap.topArtistShare", { share: r.topArtistShare, minutes: top.minutes })}
                </Text>
              </Pressable>
            </Frame>
          ) : null}

          {r.topTracks.length ? (
            <Frame kicker={t("recap.topTracksTitle")} delay={0}>
              {r.topTracks.map(({ track, plays }, i) => (
                <Pressable
                  key={track.id}
                  onPress={() =>
                    playList(
                      r.topTracks.map((x) => x.track),
                      i,
                      { type: "profile", name: title },
                    )
                  }
                  style={styles.row}
                >
                  <Text style={[styles.rank, { color: c.accent }]}>{i + 1}</Text>
                  <Cover src={track.release?.coverUrl} size={44} seed={track.id} radius={8} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {track.title}
                    </Text>
                    <Text variant="caption" muted numberOfLines={1}>
                      {track.artists.map((a) => a.name).join(", ")}
                    </Text>
                  </View>
                  <Text variant="caption" muted>
                    {t("recap.playsCount", { count: plays })}
                  </Text>
                </Pressable>
              ))}
              <Button
                title={t("recap.playAll")}
                variant="accent"
                icon={<Play size={16} color={c.onAccent} fill={c.onAccent} />}
                onPress={() =>
                  playList(
                    r.topTracks.map((x) => x.track),
                    0,
                    { type: "profile", name: title },
                  )
                }
                style={{ alignSelf: "flex-start", marginTop: 6 }}
              />
            </Frame>
          ) : null}

          {r.topGenres.length ? (
            <Frame kicker={t("recap.genresTitle")} delay={0}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {r.topGenres.map(({ genre }) => (
                  <Chip
                    key={genre.id}
                    label={genre.name}
                    onPress={() => router.push({ pathname: "/genre/[id]", params: { id: genre.slug } })}
                  />
                ))}
              </View>
              <Text muted>{t("recap.genresCount", { count: r.totals.genres })}</Text>
            </Frame>
          ) : null}

          <Frame kicker={t("recap.monthsTitle")} delay={0}>
            <View style={styles.months}>
              {r.byMonth.map((min, m) => (
                <View key={monthName(m)} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                  <View style={{ flex: 1, width: "100%", justifyContent: "flex-end" }}>
                    <View
                      style={{
                        height: `${Math.max(2, (min / maxMonth) * 100)}%`,
                        borderTopLeftRadius: 4,
                        borderTopRightRadius: 4,
                        backgroundColor: m === peakMonth ? c.accent : c.surface3,
                      }}
                    />
                  </View>
                  <Text style={{ fontSize: 9, color: c.textSubtle }}>{monthName(m).slice(0, 3)}</Text>
                </View>
              ))}
            </View>
            <Text variant="title">{t("recap.peakMonth", { month: monthName(peakMonth) })}</Text>
          </Frame>

          <Frame kicker={t("recap.personaTitle")} delay={0} highlight>
            <View style={{ alignItems: "center", gap: 10 }}>
              <View style={[styles.personaIcon, { backgroundColor: c.accentSoft }]}>
                {r.persona === "nightOwl" ? (
                  <Moon size={34} color={c.accent} />
                ) : r.persona === "earlyBird" ? (
                  <Sun size={34} color={c.accent} />
                ) : (
                  <Sparkles size={34} color={c.accent} />
                )}
              </View>
              <Text variant="hero" style={{ textAlign: "center" }}>
                {t(`recap.personas.${r.persona}`)}
              </Text>
              <Text muted style={{ textAlign: "center" }}>
                {t(`recap.personaText.${r.persona}`, { share: personaShare, count: r.totals.genres })}
              </Text>
              <Button
                title={t("recap.share")}
                variant="accent"
                icon={<Share2 size={16} color={c.onAccent} />}
                onPress={share}
                style={{ marginTop: 8 }}
              />
            </View>
          </Frame>
        </View>
      )}
    </TitledScreen>
  );
}

function Frame({
  kicker,
  children,
  delay,
  highlight,
}: {
  kicker: string;
  children: ReactNode;
  delay: number;
  highlight?: boolean;
}) {
  const c = useColors();
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).springify()}
      style={[
        styles.frame,
        { backgroundColor: c.surface1, borderColor: highlight ? `${c.accent}66` : c.border },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: c.accent }} />
        <Text variant="caption" accent style={{ letterSpacing: 1.5, textTransform: "uppercase" }}>
          {kicker}
        </Text>
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  rank: { width: 20, textAlign: "right", fontFamily: fonts.serifSemibold, fontSize: 20 },
  months: { flexDirection: "row", gap: 4, height: 130 },
  personaIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
});
