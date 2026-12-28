export type BeatGridEvent = {
  milliseconds: number;
  measureStart?: boolean;
};

/**
 * Metronome beat times that restart at every bar line, so a bar that is short or
 * long (common in pipe music) cannot push later beats off their downbeats.
 */
export function getBarAnchoredBeatTimes(
  events: BeatGridEvent[],
  beatMs: number,
  fullBarMs: number,
) {
  const endMs = events[events.length - 1]?.milliseconds ?? 0;
  if (!(beatMs > 0) || endMs <= 0) return [];
  const barStarts = [...new Set([
    0,
    ...events.filter((event) => event.measureStart).map((event) => event.milliseconds),
  ])].filter((start) => start < endMs);
  // Event and beat times are rounded separately, so allow a few milliseconds.
  const tolerance = 3;
  const times: number[] = [];
  barStarts.forEach((start, index) => {
    const end = barStarts[index + 1] ?? endMs;
    const length = end - start;
    if (index === 0 && length <= fullBarMs / 2) {
      // A pickup counts backwards from the first full bar.
      for (let beat = Math.floor((length + tolerance) / beatMs); beat >= 1; beat -= 1) {
        times.push(Math.max(0, Math.round(end - beat * beatMs)));
      }
      return;
    }
    // A sliver of a bar (such as a split pickup beside a repeat) gets no tick.
    if (length <= beatMs / 2 + tolerance) return;
    for (let beat = 0; ; beat += 1) {
      const time = Math.round(start + beat * beatMs);
      // Avoid two ticks crowding each other just before the next bar line.
      if (beat > 0 && end - time < beatMs / 2 - tolerance) break;
      if (time >= end - tolerance) break;
      times.push(time);
    }
  });
  return times;
}
