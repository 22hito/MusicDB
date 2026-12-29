/** Паузи між запитами до чужих сайтів; у тестах вимкнені. */
export const pace = { on: true };
export const wait = (ms: number) => new Promise((done) => setTimeout(done, pace.on ? ms : 0));
