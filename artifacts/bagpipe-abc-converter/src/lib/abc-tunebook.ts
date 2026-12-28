export type AbcTuneSection = {
  reference: string;
  start: number;
  end: number;
  text: string;
};

const tuneNumberField = /^X:\s*(.*?)\s*$/gm;

export function splitAbcTunebook(text: string): AbcTuneSection[] {
  if (!text.trim()) return [];

  const markers = Array.from(text.matchAll(tuneNumberField));
  if (!markers.length) {
    return [{ reference: '1', start: 0, end: text.length, text }];
  }

  return markers.map((marker, index) => {
    const markerStart = marker.index ?? 0;
    const rangeStart = index === 0 ? 0 : markerStart;
    const rangeEnd = markers[index + 1]?.index ?? text.length;
    const reference = marker[1].trim() || String(index + 1);
    return {
      reference,
      start: markerStart,
      end: rangeEnd,
      text: text.slice(rangeStart, rangeEnd),
    };
  });
}
