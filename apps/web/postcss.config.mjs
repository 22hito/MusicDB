import { fileURLToPath } from "node:url";

export default {
  plugins: {
    "@tailwindcss/postcss": {},
    [fileURLToPath(new URL("./postcss-rem.mjs", import.meta.url))]: {},
  },
};
