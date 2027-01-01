// The clock for everything that moves.
export type Frame = (time: number, dt: number) => void;

const frames = new Set<Frame>();

/** Calls `frame` for every picture, until the returned function is called. */
export function every(frame: Frame) {
  frames.add(frame);
  return () => void frames.delete(frame);
}

/**
 * Starts the clock. `last` is called after all others and says whether the
 * picture counts. If those keep taking too long, `relieve` is called.
 */
export function startFrames(
  last: (time: number, dt: number) => boolean,
  relieve: () => void,
) {
  const gaps: number[] = [];
  let before = 0;
  let drawn = 0;
  let refreshes = 0;
  let share = 1;
  let average = 16;
  let measured = 0;
  let counts = false;

  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop);
    // Every second or fourth refresh is enough on fast screens.
    if (gaps.length < 30 && before) {
      gaps.push(now - before);
      if (gaps.length === 30) {
        const gap = gaps.toSorted((a, b) => a - b)[8];
        share = Math.max(1, Math.floor(17.5 / gap));
      }
    }
    before = now;
    if (++refreshes % share) return;

    const gap = now - drawn;
    drawn = now;
    if (counts && gap < 250) {
      average += (gap - average) * 0.1;
      if (++measured > 25 && average > 22) {
        measured = 0;
        average = 16;
        relieve();
      }
    }
    const time = now / 1000;
    const dt = Math.min(0.05, gap / 1000);
    for (const frame of frames) frame(time, dt);
    counts = last(time, dt);
  });
}
