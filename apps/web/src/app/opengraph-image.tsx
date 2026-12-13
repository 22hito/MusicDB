import { OG_SIZE, siteOgImage } from "@/lib/og";

export const alt = "N'Owl — музика, незалежні артисти й люди зі схожим смаком";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return siteOgImage();
}
