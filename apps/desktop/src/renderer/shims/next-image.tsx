/** next/image у застосунку: звичайна картинка — файли лежать поруч, оптимізатор Next не потрібен. */
import type { CSSProperties, ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  fill?: boolean;
  priority?: boolean;
  quality?: number;
};

const cover: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

export default function Image({ fill, priority, quality: _q, style, alt, ...rest }: Props) {
  return (
    <img
      {...rest}
      alt={alt ?? ""}
      loading={priority ? "eager" : "lazy"}
      style={fill ? { ...cover, ...style } : style}
    />
  );
}
