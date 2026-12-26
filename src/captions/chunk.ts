import type { Word } from './align.ts';
import { spokenLength } from './clusters.ts';

export type Chunk = { words: Word[]; start: number; end: number };

const MAX_WORDS = 4;
const MAX_LETTERS = 17;

/** Splits words into on-screen groups of 2-4 that never cross a sentence. */
export function chunk(words: Word[]): Chunk[] {
  const groups: Word[][] = [];
  for (let i = 0; i < words.length; ) {
    let end = i;
    while (end < words.length && words[end]!.sentence === words[i]!.sentence) end++;
    groups.push(...splitSentence(words.slice(i, end)));
    i = end;
  }
  return groups.map((g, i) => {
    const last = g.at(-1)!;
    const next = groups[i + 1]?.[0];
    // Hold through a short gap so captions do not flicker between groups.
    const end = next && next.start - last.end < 0.5 ? next.start : last.end + 0.35;
    return { words: g, start: g[0]!.start, end };
  });
}

function splitSentence(words: Word[]): Word[][] {
  // Best split by total penalty; best[i] covers words[0..i).
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  for (let i = 1; i <= words.length; i++) {
    best[i] = { cost: Infinity, from: i - 1 };
    for (let from = Math.max(0, i - MAX_WORDS); from < i; from++) {
      const group = words.slice(from, i);
      const letters = group.reduce((s, w) => s + spokenLength(w.text), 0);
      let cost = 1 + Math.abs(group.length - 3) * 0.4;
      if (group.length === 1) cost += 3;
      if (letters > MAX_LETTERS) cost += (letters - MAX_LETTERS) * 1.2;
      // A comma belongs at the end of a group, not inside one.
      cost += group.slice(0, -1).filter((w) => /[,;:]$/.test(w.text)).length * 1.5;
      if (best[from]!.cost + cost < best[i]!.cost) best[i] = { cost: best[from]!.cost + cost, from };
    }
  }
  const out: Word[][] = [];
  for (let i = words.length; i > 0; i = best[i]!.from) out.unshift(words.slice(best[i]!.from, i));
  return out;
}
