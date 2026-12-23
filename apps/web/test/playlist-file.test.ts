import { describe, expect, it } from "vitest";
import { parsePlaylist } from "@/lib/playlist-file";

describe("перенесення плейлиста", () => {
  it("Exportify: лапки, коми в назві, кілька виконавців, BOM", () => {
    const csv =
      '\uFEFF"Track URI","Track Name","Artist URI(s)","Artist Name(s)","Album Name"\r\n' +
      '"spotify:track:1","Hello, ""World""","spotify:artist:1","Adele, Jay-Z","25"\r\n';
    expect(parsePlaylist(csv, "my_rock.csv")).toEqual([
      { title: "my rock", items: [{ artist: "Adele, Jay-Z", title: 'Hello, "World"' }] },
    ]);
  });

  it("TuneMyMusic: кілька плейлистів в одному файлі", () => {
    const csv =
      "Track name;Artist name;Album;Playlist name;Type\nNumb;Linkin Park;Meteora;Rock;Playlist\nMom;ONUKA;X;UA;Playlist";
    expect(parsePlaylist(csv).map((l) => [l.title, l.items.length])).toEqual([
      ["Rock", 1],
      ["UA", 1],
    ]);
  });

  it("дані Spotify у JSON", () => {
    const json = JSON.stringify({
      playlists: [
        {
          name: "Дорога",
          items: [{ track: { trackName: "Numb", artistName: "Linkin Park" } }, { episode: {} }],
        },
        { name: "Порожній", items: [] },
      ],
    });
    expect(parsePlaylist(json, "Playlist1.json")).toEqual([
      { title: "Дорога", items: [{ artist: "Linkin Park", title: "Numb" }] },
    ]);
  });

  it("звичайний текст: нумерація, різні тире, зайві рядки", () => {
    const text =
      "Мій список\n1. Океан Ельзи — Обійми\n2) Jay-Z - 99 Problems\n\nhttps://x.y/z\nABBA\tWaterloo";
    expect(parsePlaylist(text)[0]!.items).toEqual([
      { artist: "Океан Ельзи", title: "Обійми" },
      { artist: "Jay-Z", title: "99 Problems" },
      { artist: "ABBA", title: "Waterloo" },
    ]);
    expect(parsePlaylist("просто слова")).toEqual([]);
  });
});
