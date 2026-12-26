// Sinhala length is measured in written letters (clusters), not code points.
// Intl.Segmenter alone is wrong here: it splits ක්‍රි after the zero-width
// joiner, so any piece ending in hal-kirima + ZWJ is joined to the next one.
const segmenter = new Intl.Segmenter('si', { granularity: 'grapheme' });
const JOINS_NEXT = '\u0dca\u200d';

export function clusters(text: string): string[] {
  const out: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = out.at(-1);
    if (last?.endsWith(JOINS_NEXT)) out[out.length - 1] = last + segment;
    else out.push(segment);
  }
  return out;
}

/** Number of spoken letters: punctuation and spaces do not count. */
export const spokenLength = (text: string): number => clusters(text).filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
