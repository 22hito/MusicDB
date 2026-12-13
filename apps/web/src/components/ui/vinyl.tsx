import { cn } from "@/lib/cn";
import { Cover } from "./cover";

/**
 * Обкладинка поточної пісні (плеєр, «зараз грає», підсумки року). Колись — платівка, що оберталась; тепер
 * звичайний конверт: рух на екрані лишаємо для того, що людина зробила сама.
 * Розмір — або числом (`size`), або класами (`className` з w-/h-).
 */
export function Vinyl({
  src,
  seed,
  size,
  imageSize,
  className,
}: {
  src: string | null | undefined;
  seed: string;
  playing?: boolean;
  size?: number;
  /** Розмір запитуваної картинки — той самий, що в сусідньої обкладинки, щоб браузер узяв її з кешу. */
  imageSize?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("relative block shrink-0", className)}
      style={size ? { width: size, height: size } : undefined}
      aria-hidden
    >
      <Cover src={src} alt="" size={imageSize ?? size ?? 160} seed={seed} className="size-full" />
    </span>
  );
}
