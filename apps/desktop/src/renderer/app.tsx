/**
 * Маршрути застосунку. Сторінки — ті самі компоненти, що й на сайті; дані сторінок пісні, альбому,
 * виконавця тощо, які на сайті приходять із сервера, тут завантажуються перед показом.
 */
import { endpoints } from "@musicdb/contracts/client";
import { decodeGroove, decodeQuiz, presetById } from "@musicdb/groove";
import { dictionaries, type Locale } from "@musicdb/i18n";
import { useEndpoint } from "@musicdb/sdk/react";
import type { ReactNode } from "react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Outlet, Route, Routes, useParams, useSearchParams } from "react-router";
import AtlasCreditsPage from "@/app/(shell)/atlas/credits/page";
import { AboutView } from "@/components/pages/about";
import { AdminView } from "@/components/pages/admin";
import { AfishaView } from "@/components/pages/afisha";
import { AlbumView } from "@/components/pages/album";
import { ArtistView } from "@/components/pages/artist";
import { AtlasView } from "@/components/pages/atlas";
import { AtlasFamilyView } from "@/components/pages/atlas-family";
import { AuthForm } from "@/components/pages/auth";
import { BattleView } from "@/components/pages/battle";
import { BattleNewView } from "@/components/pages/battle-new";
import { BattleSharedView } from "@/components/pages/battle-shared";
import { CatalogView } from "@/components/pages/catalog";
import { GenreView, LibraryView, LikedSongsView } from "@/components/pages/collections";
import { CommunityView, ThreadView } from "@/components/pages/community";
import { ConcertsView } from "@/components/pages/concerts";
import { DailyView } from "@/components/pages/daily";
import { ArtistsView, RecommendationsView } from "@/components/pages/discover";
import { FollowList } from "@/components/pages/follow-list";
import { HomeView } from "@/components/pages/home";
import { ImportView } from "@/components/pages/import";
import { LabView } from "@/components/pages/lab";
import { LabBeatView } from "@/components/pages/lab-beat";
import { LearnView } from "@/components/pages/learn";
import { MessagesView } from "@/components/pages/messages";
import { NotificationsView } from "@/components/pages/notifications";
import { ForgotPassword } from "@/components/pages/password";
import { PlayView } from "@/components/pages/play";
import { PlaylistView } from "@/components/pages/playlist";
import { PremiumView } from "@/components/pages/premium";
import { ProfileView } from "@/components/pages/profile";
import { QuizHubView } from "@/components/pages/quiz";
import { QuizView } from "@/components/pages/quiz-play";
import { AnnouncementView, CalendarView, NewReleasesView, UpcomingView } from "@/components/pages/releases";
import { SearchView } from "@/components/pages/search";
import { SettingsView } from "@/components/pages/settings";
import { StatsView } from "@/components/pages/stats";
import { TasteView } from "@/components/pages/taste";
import { TimeMachineView } from "@/components/pages/time-machine";
import { TopView } from "@/components/pages/top";
import { TrackView } from "@/components/pages/track";
import { UploadView } from "@/components/pages/upload";
import { WeeklyView } from "@/components/pages/weekly";
import { WelcomeView } from "@/components/pages/welcome";
import { WheelView } from "@/components/pages/wheel";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/shell/app-shell";
import { RightPanel } from "@/components/shell/right-panel";
import { MessagesContext, useT } from "@/lib/i18n";
import { isQuiz } from "@/lib/quiz";
import { DesktopBridge } from "./bridge";
import { TitleBar } from "./title-bar";

function Shell() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function Missing() {
  const t = useT();
  return <p className="py-24 text-center text-lg text-muted">{t("common.notFound")}</p>;
}

function Loading() {
  return (
    <div className="space-y-4 p-6">
      <div className="skeleton h-56 rounded-2xl" />
      <div className="skeleton h-10 w-1/2 rounded-lg" />
      <div className="skeleton h-80 rounded-2xl" />
    </div>
  );
}

/** Завантажити сутність за :id з адреси й показати сторінку, коли дані є. */
function Detail<T>({
  load,
  render,
}: {
  load: (id: string) => { data: T | undefined; isError: boolean };
  render: (id: string, data: T) => ReactNode;
}) {
  const { id = "" } = useParams();
  const { data, isError } = load(id);
  if (isError) return <Missing />;
  if (!data) return <Loading />;
  return <>{render(id, data)}</>;
}

const useTrack = (id: string) => useEndpoint(endpoints.tracks.get, { params: { id } });
const useArtist = (id: string) => useEndpoint(endpoints.artists.get, { params: { id } });
const useRelease = (id: string) => useEndpoint(endpoints.releases.get, { params: { id } });
const useBattle = (id: string) => useEndpoint(endpoints.battle.get, { params: { id } });
const usePlaylist = (id: string) => useEndpoint(endpoints.playlists.get, { params: { id } });
const useGenre = (id: string) => useEndpoint(endpoints.genres.get, { params: { id } });
const useProfile = (id: string) => useEndpoint(endpoints.users.get, { params: { id } });

function Id({ children }: { children: (id: string) => ReactNode }) {
  const { id = "" } = useParams();
  return <>{children(id)}</>;
}

function Lab() {
  const [q] = useSearchParams();
  return <LabView shared={decodeQuiz(q.get("r"))} />;
}

function LabBeat() {
  const [q] = useSearchParams();
  const sound = presetById(q.get("s"));
  return (
    <LabBeatView initial={decodeGroove(q.get("b")) ?? sound?.groove ?? null} sound={sound?.id ?? null} />
  );
}

function App({ locale }: { locale: Locale }) {
  return (
    <MessagesContext.Provider value={dictionaries}>
      <Providers locale={locale}>
        <TitleBar />
        <DesktopBridge />
        <Routes>
          <Route path="/login" element={<AuthForm mode="login" />} />
          <Route path="/signup" element={<AuthForm mode="signup" />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route element={<Shell />}>
            <Route index element={<HomeView />} />
            <Route path="search" element={<SearchView />} />
            <Route path="atlas" element={<AtlasView />} />
            <Route path="atlas/credits" element={<AtlasCreditsPage />} />
            <Route path="atlas/:id" element={<Id>{(id) => <AtlasFamilyView key={id} slug={id} />}</Id>} />
            <Route path="lab" element={<Lab />} />
            <Route path="lab/beat" element={<LabBeat />} />
            <Route path="releases" element={<NewReleasesView />} />
            <Route path="concerts" element={<ConcertsView />} />
            <Route path="releases/upcoming" element={<UpcomingView />} />
            <Route path="releases/upcoming/:id" element={<Id>{(id) => <AnnouncementView id={id} />}</Id>} />
            <Route path="releases/calendar" element={<CalendarView />} />
            <Route path="play" element={<PlayView />} />
            <Route path="afisha" element={<AfishaView />} />
            <Route path="learn" element={<LearnView />} />
            <Route path="top" element={<TopView />} />
            <Route path="artists" element={<ArtistsView />} />
            <Route path="recommendations" element={<RecommendationsView />} />
            <Route path="catalog" element={<CatalogView />} />
            <Route path="library" element={<LibraryView />} />
            <Route path="collection/tracks" element={<LikedSongsView />} />
            <Route path="community" element={<CommunityView />} />
            <Route path="community/:id" element={<Id>{(id) => <ThreadView id={id} />}</Id>} />
            <Route path="messages" element={<MessagesView />} />
            <Route path="messages/:id" element={<Id>{(id) => <MessagesView conversationId={id} />}</Id>} />
            <Route path="notifications" element={<NotificationsView />} />
            <Route path="settings" element={<SettingsView />} />
            <Route path="stats" element={<StatsView />} />
            <Route path="taste" element={<TasteView />} />
            <Route path="time-machine" element={<TimeMachineView />} />
            <Route path="upload" element={<UploadView />} />
            <Route path="wheel" element={<WheelView />} />
            <Route path="battle" element={<BattleView />} />
            <Route path="battle/week" element={<WeeklyView />} />
            <Route path="daily" element={<DailyView />} />
            <Route path="daily/ua" element={<DailyView mode="ua" />} />
            <Route path="quiz" element={<QuizHubView />} />
            <Route
              path="quiz/:id"
              element={<Id>{(id) => (isQuiz(id) ? <QuizView id={id} /> : <QuizHubView />)}</Id>}
            />
            <Route path="import" element={<ImportView />} />
            <Route path="about" element={<AboutView />} />
            <Route path="welcome" element={<WelcomeView />} />
            <Route path="battle/new" element={<BattleNewView />} />
            <Route
              path="battle/:id"
              element={
                <Detail
                  load={useBattle}
                  render={(id, d) => <BattleSharedView key={id} id={id} initial={d} />}
                />
              }
            />
            <Route path="admin" element={<AdminView />} />
            <Route path="premium" element={<PremiumView />} />
            <Route
              path="queue"
              element={
                <div className="h-[calc(100dvh-200px)] px-2">
                  <RightPanel panel="queue" />
                </div>
              }
            />
            <Route
              path="track/:id"
              element={
                <Detail load={useTrack} render={(id, d) => <TrackView key={id} id={id} initial={d} />} />
              }
            />
            <Route
              path="artist/:id"
              element={
                <Detail load={useArtist} render={(id, d) => <ArtistView key={id} id={id} initial={d} />} />
              }
            />
            <Route
              path="album/:id"
              element={
                <Detail load={useRelease} render={(id, d) => <AlbumView key={id} id={id} initial={d} />} />
              }
            />
            <Route
              path="playlist/:id"
              element={
                <Detail
                  load={usePlaylist}
                  render={(id, d) => <PlaylistView key={id} id={id} initial={d} />}
                />
              }
            />
            <Route
              path="genre/:id"
              element={
                <Detail
                  load={useGenre}
                  render={(id, d) => <GenreView key={id} slug={d.slug} initial={d} />}
                />
              }
            />
            <Route
              path="user/:id"
              element={
                <Detail load={useProfile} render={(id, d) => <ProfileView key={id} id={id} initial={d} />} />
              }
            />
            <Route
              path="user/:id/followers"
              element={<Id>{(id) => <FollowList id={id} kind="followers" />}</Id>}
            />
            <Route
              path="user/:id/following"
              element={<Id>{(id) => <FollowList id={id} kind="following" />}</Id>}
            />
            <Route path="*" element={<Missing />} />
          </Route>
        </Routes>
      </Providers>
    </MessagesContext.Provider>
  );
}

export function mount(el: HTMLElement) {
  const locale = (document.documentElement.lang === "en" ? "en" : "uk") as Locale;
  createRoot(el).render(
    <StrictMode>
      <BrowserRouter>
        <App locale={locale} />
      </BrowserRouter>
    </StrictMode>,
  );
}
