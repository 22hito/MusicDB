"use client";
import type { ImportSong, Track } from "@musicdb/contracts/client";
/** Перенесення плейлиста: посилання, файл або текст — і вже знайдені в каталозі пісні стають плейлистом. */
import { ApiError } from "@musicdb/sdk";
import { useMe, usePlaylistActions } from "@musicdb/sdk/react";
import { ArrowRight, Check, FileUp, ListMusic } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { type ParsedList, parsePlaylist } from "@/lib/playlist-file";
import "./stages.css";

const MAX = 500;
const CHUNK = 100;
const field =
  "w-full rounded-2xl border border-line bg-surface-1 px-4 text-[16px] outline-none transition-colors placeholder:text-subtle focus:border-accent";

type Matched = { title: string; items: { song: ImportSong; track: Track | null }[] };

export function ImportView() {
  const t = useT();
  const me = useMe();
  const router = useRouter();
  const actions = usePlaylistActions();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [drop, setDrop] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lists, setLists] = useState<ParsedList[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Matched | null>(null);
  const [name, setName] = useState("");
  const [showMissing, setShowMissing] = useState(false);

  const fail = (code: string | null | undefined) =>
    setProblem(
      code === "spotify_link"
        ? t("importer.spotifyLink")
        : code === "bad_link"
          ? t("importer.badLink")
          : code === "playlist_closed"
            ? t("importer.closed")
            : t("errors.generic"),
    );

  const match = async (list: ParsedList) => {
    const songs = list.items.slice(0, MAX);
    setLists(null);
    setProgress(0);
    try {
      const items: Matched["items"] = [];
      for (let i = 0; i < songs.length; i += CHUNK) {
        const part = songs.slice(i, i + CHUNK);
        const r = await api.imports.match({ body: { items: part } });
        items.push(...part.map((song, k) => ({ song, track: r.items[k] ?? null })));
        setProgress(items.length / songs.length);
      }
      setName((list.title || t("importer.defaultName")).slice(0, 100));
      setResult({ title: list.title, items });
    } catch (e) {
      fail(e instanceof ApiError ? e.code : null);
    }
    setProgress(null);
  };

  const take = (found: ParsedList[]) => {
    if (!found.length) return setProblem(t("importer.nothing"));
    if (found.length === 1) return void match(found[0]!);
    setLists(found);
  };

  const submit = async () => {
    setProblem(null);
    const raw = text.trim();
    if (!/^(https?:\/\/|www\.|[a-z.]+\.(com|be)\/)\S+$/i.test(raw)) return take(parsePlaylist(raw));
    setProgress(0);
    try {
      await match(await api.imports.read({ body: { url: raw } }));
    } catch (e) {
      setProgress(null);
      fail(e instanceof ApiError ? e.code : null);
    }
  };
  const open = async (f: File | undefined) => {
    setProblem(null);
    if (!f) return;
    if (f.size > 15_000_000 || /\.(zip|xlsx?|pdf)$/i.test(f.name)) return setProblem(t("importer.badFile"));
    take(parsePlaylist(await f.text(), f.name));
  };

  const found = result?.items.flatMap((x) => (x.track ? [x.track] : [])) ?? [];
  const missing = result?.items.filter((x) => !x.track) ?? [];
  const save = () => {
    const trackIds = [...new Set(found.map((x) => x.id))];
    actions.create.mutate(
      { title: name.trim() || t("importer.defaultName"), visibility: "private", trackIds },
      {
        onSuccess: (p) => {
          toast(t("playlist.created"));
          router.push(`/playlist/${p.id}`);
        },
        onError: () => toast.error(t("errors.generic")),
      },
    );
  };
  const reset = () => {
    setResult(null);
    setLists(null);
    setText("");
    setShowMissing(false);
  };

  return (
    <div className="mx-auto max-w-[760px] px-4 pt-4 pb-12 sm:px-6">
      <h1 className="arena-title text-[44px] text-balance sm:text-[72px]">{t("importer.title")}</h1>

      {!me.isLoading && !me.data ? (
        <div className="mt-5">
          <p className="mb-4 text-[17px] text-muted">{t("importer.guest")}</p>
          <Button variant="accent" size="lg" asChild>
            <Link href="/login?next=/import">{t("common.signIn")}</Link>
          </Button>
        </div>
      ) : progress !== null ? (
        <div className="mt-10" role="status">
          <p className="text-[19px] font-semibold">{t("importer.working")}</p>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full origin-left rounded-full bg-accent transition-transform duration-500"
              style={{ transform: `scaleX(${Math.max(0.04, progress)})` }}
            />
          </div>
        </div>
      ) : lists ? (
        <section className="mt-6">
          <h2 className="text-[20px] font-bold">{t("importer.which")}</h2>
          <ul className="mt-3 space-y-1">
            {lists.map((l, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => match(l)}
                  className="flex min-h-14 w-full items-center gap-3.5 rounded-xl px-3 text-left transition-colors hover:bg-surface-2"
                >
                  <ListMusic className="size-5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-[16.5px] font-semibold">
                    {l.title || t("importer.defaultName")}
                  </span>
                  <span className="text-[15px] text-muted tabular-nums">{l.items.length}</span>
                  <ArrowRight className="size-4.5 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : result ? (
        <section className="mt-6">
          <p className="text-[21px] font-bold">
            {t("importer.found", { x: found.length, n: result.items.length })}
          </p>
          {found.length ? (
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                aria-label={t("importer.name")}
                className={cn(field, "h-13 flex-1")}
              />
              <Button
                variant="accent"
                size="lg"
                className="h-13"
                disabled={actions.create.isPending}
                onClick={save}
              >
                <Check className="size-5" /> {t("importer.save")}
              </Button>
            </div>
          ) : null}
          <ol className="mt-6 divide-y divide-line">
            {found.slice(0, 60).map((x, i) => (
              <li key={`${x.id}-${i}`} className="flex items-center gap-3.5 py-2">
                <Cover
                  src={x.release?.coverUrl ?? null}
                  alt=""
                  size={44}
                  seed={x.id}
                  className="w-11 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[15.5px] font-semibold">{x.title}</span>
                  <span className="block truncate text-[14px] text-muted">
                    {x.artists.map((a) => a.name).join(", ")}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {found.length > 60 ? (
            <p className="mt-3 text-[15px] text-muted">{t("battle.andMore", { count: found.length - 60 })}</p>
          ) : null}
          {missing.length ? (
            <div className="mt-6">
              <button
                type="button"
                aria-expanded={showMissing}
                onClick={() => setShowMissing((v) => !v)}
                className="text-[16px] font-semibold underline underline-offset-4"
              >
                {t("importer.missing", { n: missing.length })}
              </button>
              {showMissing ? (
                <ul className="mt-3 space-y-1.5 text-[15px] text-muted">
                  {missing.map((x, i) => (
                    <li key={i}>
                      {x.song.artist ? `${x.song.artist} — ` : ""}
                      {x.song.title}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <Button variant="outline" className="mt-7" onClick={reset}>
            {t("importer.another")}
          </Button>
        </section>
      ) : (
        <>
          <form
            className="mt-6"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDrop(true);
            }}
            onDragLeave={() => setDrop(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrop(false);
              void open(e.dataTransfer.files[0]);
            }}
          >
            <label htmlFor="import-text" className="mb-2 block text-[16px] font-semibold">
              {t("importer.label")}
            </label>
            <textarea
              id="import-text"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("importer.placeholder")}
              className={cn(field, "resize-y py-3.5 leading-relaxed", drop && "border-accent bg-accent-soft")}
            />
            {problem ? (
              <p role="alert" className="mt-3 text-[15.5px] font-medium text-danger">
                {problem}
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button type="submit" variant="accent" size="lg" disabled={!text.trim()}>
                {t("importer.go")}
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={() => file.current?.click()}>
                <FileUp className="size-5" /> {t("importer.file")}
              </Button>
              <input
                ref={file}
                type="file"
                accept=".csv,.json,.txt,text/csv,text/plain,application/json"
                className="hidden"
                onChange={(e) => {
                  void open(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          </form>
          <section className="mt-10 border-t border-line pt-6">
            <h2 className="text-[20px] font-bold">{t("importer.spotify")}</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[16.5px] leading-relaxed">
              <li>
                {t("importer.step1")}{" "}
                <a
                  href="https://exportify.app/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-accent underline underline-offset-4"
                >
                  Exportify
                </a>{" "}
                {t("importer.or")}{" "}
                <a
                  href="https://www.tunemymusic.com/transfer/spotify-to-file"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-accent underline underline-offset-4"
                >
                  TuneMyMusic
                </a>
              </li>
              <li>{t("importer.step2")}</li>
              <li>{t("importer.step3")}</li>
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
