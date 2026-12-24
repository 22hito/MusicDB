/**
 * Розміри, які CDN Deezer тримає готовими. Будь-який інший розмір чи WebP він робить на льоту, і перша людина
 * чекає зайві пів секунди, тож беремо лише ці.
 */
const DEEZER = [56, 120, 250, 500, 1000];
/** Cover Art Archive: мініатюри, що є в кожної обкладинки. */
const ARCHIVE = [250, 500, 1200];

/** Найменший готовий розмір, якого вистачить (із запасом на 7%: збільшення на кілька відсотків непомітне). */
const nearest = (ready: number[], px: number) => ready.find((w) => px <= w * 1.07) ?? ready.at(-1)!;

/** Картинка потрібного розміру; якщо джерело розмірів не має — як є. */
export function sized(url: string | null | undefined, px: number): string | null {
  if (!url) return null;
  if (url.includes("dzcdn.net")) {
    const size = nearest(DEEZER, px);
    return url.replace(/\/\d+x\d+-/, `/${size}x${size}-`);
  }
  if (url.includes("coverartarchive.org"))
    return url.replace(/-(250|500|1200)(\.\w+)$/, `-${nearest(ARCHIVE, px)}$2`);
  if (url.includes("mzstatic.com")) {
    const size = Math.min(1000, Math.max(80, Math.ceil(px / 100) * 100));
    return url.replace(/\/\d+x\d+bb\.\w+$/, `/${size}x${size}bb.webp`);
  }
  if (url.includes("googleusercontent.com"))
    return url.replace(/=s\d+(-c)?$/, `=s${Math.min(px * 2, 512)}-c`);
  return url;
}

/**
 * Варіанти для <img srcset>: від найменшого до потрібного. Браузер сам бере менший, коли місця під картинку
 * мало (телефон, вузька колонка), — той, що не вміє sizes="auto", рахує від fallback.
 */
export function imageSet(url: string | null | undefined, px: number) {
  const src = sized(url, px);
  if (!src || !url?.includes("dzcdn.net")) return { src };
  const max = nearest(DEEZER, px);
  const widths = DEEZER.filter((w) => w >= 120 && w <= max);
  if (widths.length < 2) return { src };
  return { src, srcSet: widths.map((w) => `${sized(url, w)} ${w}w`).join(", ") };
}
