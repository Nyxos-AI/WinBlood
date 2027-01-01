export const clamp = (x: number, low = 0, high = 1) =>
  Math.max(low, Math.min(high, x));

/** What separates decimals where the visitor lives. */
export const POINT = (1.1).toLocaleString()[1];

export const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
/** 1:05 */
export const minutes = (s: number) => `${Math.floor(s / 60)}:${two(s % 60)}`;
/** 05.23 */
export const hundredths = (s: number) =>
  two(s % 60) + POINT + two((s * 100) % 100);

export const shortTime = (date: Date, timeZone?: string) =>
  date.toLocaleTimeString([], { timeZone, timeStyle: "short" });
/** 130509, as in file names. */
export const digits = (date: Date, separator = "") =>
  date.toTimeString().slice(0, 8).replaceAll(":", separator);

/** With one decimal, where 0.05 is rounded up. */
export const decimal = (n: number) =>
  (n + 1e-6).toLocaleString(undefined, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
