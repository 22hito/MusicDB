/** Для ref: щойно кнопка з'явилася, вона у фокусі (Enter веде далі) і її видно над нижньою панеллю телефона. */
export const focusOnMount = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
};
