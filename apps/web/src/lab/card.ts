"use client";
/** Картка результату для сторіз (1080×1350 PNG): малюється в браузері, нікуди не надсилається. */
import type { GenreId, Groove } from "@musicdb/groove";
import { presetById } from "@musicdb/groove";

const W = 1080;
const H = 1350;

const fontOf = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function eye(c: CanvasRenderingContext2D, cx: number, cy: number, scale: number, g: Groove) {
  c.save();
  c.translate(cx, cy);
  c.scale(scale, scale);
  c.fillStyle = "#090c14";
  c.strokeStyle = "#b9781d";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, 114, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.lineCap = "round";
  for (const [row, r, w, color] of [
    ["hat", 104, 9, "#a9c4ff"],
    ["snare", 90, 12, "#ff5d7a"],
    ["kick", 73, 15, "#f5b83d"],
  ] as const)
    for (let i = 0; i < 16; i++) {
      const hit = g.rows[row][i]!;
      const a0 = (i / 16) * 2 * Math.PI - Math.PI / 2 - Math.PI / 16 + 0.05;
      c.beginPath();
      c.arc(0, 0, r, a0, a0 + Math.PI / 8 - 0.1);
      c.strokeStyle = hit ? color : "#262b3b";
      c.lineWidth = hit ? (hit === 1 ? w * 0.45 : w) : 2;
      c.stroke();
    }
  const iris = c.createRadialGradient(-10, -16, 4, 0, 0, 62);
  iris.addColorStop(0, "#ffe3a1");
  iris.addColorStop(0.6, "#f5b83d");
  iris.addColorStop(1, "#b9781d");
  c.fillStyle = iris;
  c.beginPath();
  c.arc(0, 0, 60, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#0a0c14";
  c.beginPath();
  c.arc(0, 0, 32, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fff";
  c.beginPath();
  c.arc(-11, -13, 9, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Найбільший кегль, за якого текст уміщується в ширину. */
function fit(
  c: CanvasRenderingContext2D,
  text: string,
  font: (px: number) => string,
  max: number,
  px: number,
) {
  let size = px;
  c.font = font(size);
  while (size > 30 && c.measureText(text).width > max) {
    size -= 4;
    c.font = font(size);
  }
  return size;
}

export async function drawCard(opts: {
  kicker: string;
  genres: { id: GenreId; name: string; share: number }[];
  site: string;
}): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const serif = fontOf("--font-playfair", "Georgia");
  const sans = fontOf("--font-inter", "sans-serif");
  const cond = fontOf("--font-oswald", "sans-serif");

  const bg = c.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1a1330");
  bg.addColorStop(0.5, "#0b0e18");
  bg.addColorStop(1, "#1d140a");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  // Голова сови з двома очима: два найближчі жанри.
  c.save();
  c.translate(135, 110);
  c.scale(1.5, 1.5);
  const fur = c.createLinearGradient(0, 0, 540, 330);
  fur.addColorStop(0, "#ffcf6b");
  fur.addColorStop(1, "#eda52c");
  c.fillStyle = fur;
  c.fill(
    new Path2D(
      "M62 12 C104 40 150 50 196 46 C244 38 296 38 344 46 C390 50 436 40 478 12 C486 58 508 96 516 146 C530 246 446 322 270 322 C94 322 10 246 24 146 C32 96 54 58 62 12 Z",
    ),
  );
  eye(c, 150, 172, 1, presetById(opts.genres[0]!.id)!.groove);
  eye(c, 390, 172, 1, presetById(opts.genres[1]!.id)!.groove);
  c.fillStyle = "#d97324";
  c.fill(new Path2D("M270 214 L292 244 L270 286 L248 244 Z"));
  c.restore();

  c.textAlign = "center";
  c.fillStyle = "#f5b83d";
  c.font = `500 34px ${cond}`;
  c.fillText(opts.kicker.toUpperCase(), W / 2, 700);
  c.fillStyle = "#f4efe4";
  const size = fit(c, opts.genres[0]!.name, (px) => `700 ${px}px ${serif}`, W - 160, 132);
  c.fillText(opts.genres[0]!.name, W / 2, 740 + size * 0.85);

  let y = 960;
  const top = opts.genres[0]!.share;
  for (const g of opts.genres.slice(0, 3)) {
    c.textAlign = "left";
    c.fillStyle = "#f4efe4";
    c.font = `600 34px ${sans}`;
    c.fillText(g.name, 140, y);
    c.textAlign = "right";
    c.fillStyle = "#aeb4c6";
    c.fillText(`${Math.round(g.share * 100)}%`, W - 140, y);
    c.fillStyle = "#262b3b";
    c.beginPath();
    c.roundRect(140, y + 18, W - 280, 14, 7);
    c.fill();
    c.fillStyle = "#f5b83d";
    c.beginPath();
    c.roundRect(140, y + 18, Math.max(14, ((W - 280) * g.share) / top), 14, 7);
    c.fill();
    y += 94;
  }
  c.textAlign = "center";
  c.fillStyle = "#aeb4c6";
  c.font = `500 32px ${sans}`;
  c.fillText(opts.site, W / 2, H - 60);
  return new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error("canvas"))), "image/png"),
  );
}

/** Телефон — системне меню з файлом; комп'ютер — звичайне завантаження. */
export async function saveCard(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
