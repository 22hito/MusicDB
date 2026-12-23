"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { playerStore, usePlayer } from "@/player/store";

const path = (url: string) => url.split("?")[0];

export type Clip = {
  playing: boolean;
  at: () => number;
  toggle: () => void;
  stop: () => void;
  play: () => void;
};

/** Уривок грає з початку й сам спиняється на дозволеній секунді; головний плеєр на цей час стає на паузу. */
export function useClip(url: string | undefined, seconds: number, onStale: () => void): Clip {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const limit = useRef(seconds);
  limit.current = seconds;
  const stale = useRef(onStale);
  stale.current = onStale;
  const volume = usePlayer((s) => (s.muted ? 0 : s.volume));

  useEffect(() => {
    const el = new Audio();
    el.preload = "auto";
    audio.current = el;
    const off = () => setPlaying(false);
    el.addEventListener("pause", off);
    el.addEventListener("ended", off);
    el.addEventListener("error", () => {
      off();
      // Посилання живе чверть години: сторінка могла довго стояти відкритою.
      if (el.getAttribute("src")) stale.current();
    });
    const unsubscribe = playerStore.subscribe((s, prev) => {
      if (s.status === "playing" && prev.status !== "playing") el.pause();
    });
    return () => {
      unsubscribe();
      el.pause();
      el.removeAttribute("src");
    };
  }, []);

  // Нове посилання на той самий уривок не має переривати звук.
  useEffect(() => {
    const el = audio.current;
    if (!el || !url || el.src === url) return;
    // Те саме аудіо з новим підписом — чекаємо паузи; інша пісня — перемикаємо одразу.
    if (el.paused || path(el.src) !== path(url)) el.src = url;
  }, [url]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  // timeupdate приходить чотири рази на секунду — для уривка в одну секунду це загрубо.
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      const el = audio.current;
      if (el && el.currentTime >= limit.current) el.pause();
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const stop = useCallback(() => audio.current?.pause(), []);
  const play = useCallback(() => {
    const el = audio.current;
    if (!el?.getAttribute("src")) return;
    playerStore.getState().pause();
    el.currentTime = 0;
    el.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }, []);
  const toggle = useCallback(() => {
    if (audio.current && !audio.current.paused) audio.current.pause();
    else play();
  }, [play]);
  // Пауза спрацьовує на кадр пізніше межі — без обмеження засвітилася б крапка наступного відрізка.
  const at = useCallback(() => Math.min(audio.current?.currentTime ?? 0, limit.current), []);
  return { playing, at, toggle, stop, play };
}
