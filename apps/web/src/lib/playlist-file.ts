/**
 * Розбір перенесеного плейлиста в браузері: CSV з Exportify чи TuneMyMusic, JSON із «Завантажити мої дані» Spotify
 * або просто рядки «Виконавець — Назва».
 */
import type { ImportSong } from "@musicdb/contracts/client";

export type ParsedList = { title: string; items: ImportSong[] };

const cut = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 300);
const song = (artist: unknown, title: unknown): ImportSong[] => {
  const t = cut(String(title ?? ""));
  return t ? [{ artist: cut(String(artist ?? "")), title: t }] : [];
};

/** CSV з лапками, переносами рядків усередині поля й будь-яким із трьох роздільників. */
export function parseCsv(text: string): string[][] {
  const head = text.slice(0, text.search(/[\r\n]|$/));
  const sep = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !field) quoted = true;
    else if (c === sep) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows.filter((r) => r.some((x) => x.trim()));
}

function fromCsv(text: string, title: string): ParsedList[] {
  const [head, ...rows] = parseCsv(text);
  const names = (head ?? []).map((x) => x.trim().toLowerCase());
  const col = (...options: RegExp[]) => {
    for (const re of options) {
      const i = names.findIndex((n) => re.test(n));
      if (i >= 0) return i;
    }
    return -1;
  };
  const t = col(/^(track|song) ?name$/, /^(track|song|title|назва|пісня)$/, /track.*name|title/);
  const a = col(/^artist ?name(\(s\)|s)?$/, /^(artists?|виконавець|виконавці)$/, /artist.*name/);
  if (t < 0 || a < 0) return [];
  const list = col(/^playlist ?name$/);
  const out = new Map<string, ImportSong[]>();
  for (const r of rows) {
    const key = (list >= 0 && r[list]?.trim()) || title;
    out.set(key, [...(out.get(key) ?? []), ...song(r[a], r[t])]);
  }
  return [...out].map(([name, items]) => ({ title: name, items }));
}

type Json = { [k: string]: unknown };
function fromJson(text: string, title: string): ParsedList[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const root = data as Json;
  const pick = (x: Json): ImportSong[] => {
    const t = (x.track && typeof x.track === "object" ? x.track : x) as Json;
    return song(t.artistName ?? t.artist, t.trackName ?? t.title ?? t.track ?? t.name);
  };
  if (Array.isArray(root?.playlists))
    return (root.playlists as Json[]).map((p) => ({
      title: cut(String(p.name ?? title)),
      items: Array.isArray(p.items) ? (p.items as Json[]).flatMap(pick) : [],
    }));
  const flat = Array.isArray(data) ? data : root?.tracks;
  return Array.isArray(flat) ? [{ title, items: (flat as Json[]).flatMap(pick) }] : [];
}

function fromLines(text: string, title: string): ParsedList[] {
  const items = text.split(/\r?\n/).flatMap((raw) => {
    const line = raw.replace(/^\s*\d{1,3}\s*[.)]\s+/, "").trim();
    if (!line || /^https?:\/\//.test(line)) return [];
    const m = /^(.+?)(?:\s+[-–—]\s+|\s*—\s*|\t+)(.+)$/.exec(line);
    return m ? song(m[1], m[2]) : [];
  });
  return [{ title, items }];
}

/** Порожній список — нічого не розпізнали. */
export function parsePlaylist(text: string, fileName = ""): ParsedList[] {
  const body = text.replace(/^\uFEFF/, "").trim();
  const title = cut(fileName.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/_/g, " "));
  const lists = /^[[{]/.test(body) ? fromJson(body, title) : fromCsv(body, title);
  const found = lists.filter((l) => l.items.length);
  return found.length ? found : fromLines(body, title).filter((l) => l.items.length);
}
