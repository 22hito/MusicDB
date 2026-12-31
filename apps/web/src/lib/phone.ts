/** Телефон, як його не поверни. Те саме, що варіант phone у globals.css. */
export const isPhone = () =>
  window.matchMedia("(pointer: coarse) and (max-width: 639.98px), (pointer: coarse) and (max-height: 500px)")
    .matches;
