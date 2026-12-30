// Times every word of a verified script against a recording, with no speech
// recognition. Sentences are pinned to real pauses; inside a sentence each word
// gets speech time in proportion to its length.
import { spokenLength } from './clusters.ts';

export type Silence = { start: number; end: number };
export type Word = { text: string; start: number; end: number; sentence: number };
export type SentenceSpan = { start: number; end: number };
/** warnings name sentences whose timing should be checked by ear. */
export type Alignment = { words: Word[]; sentences: SentenceSpan[]; warnings: string[] };

export type AlignInput = {
  sentences: string[];
  silences: Silence[];
  duration: number;
  /** Sentence number (from 1) to its exact start in seconds. Overrides detection. */
  anchors?: Record<string, number>;
};

const EDGE = 0.05;
/** A sentence read this much faster or slower than the typical one is suspect. */
const PACE_LIMIT = 1.5;

export function align({ sentences, silences, duration, anchors = {} }: AlignInput): Alignment {
  const n = sentences.length;
  if (!n) throw new Error('The script has no sentences.');
  const lengths = sentences.map(spokenLength);
  lengths.forEach((l, i) => {
    if (!l) throw new Error(`Sentence ${i + 1} has no spoken letters.`);
  });

  const first = silences.find((s) => s.start <= EDGE);
  const last = silences.findLast((s) => s.end >= duration - EDGE);
  const speechStart = anchors['1'] ?? first?.end ?? 0;
  const speechEnd = last && last !== first ? last.start : duration;
  const inner = silences.filter((s) => s.start > speechStart && s.end < speechEnd);

  // Seconds of actual speech between two times, pauses excluded.
  const spoken = (a: number, b: number) =>
    b - a - inner.reduce((sum, s) => sum + Math.max(0, Math.min(b, s.end) - Math.max(a, s.start)), 0);
  const rate = spoken(speechStart, speechEnd) / lengths.reduce((a, b) => a + b, 0);

  // options[i]: pauses that could separate sentence i+1 from sentence i+2.
  const options = Array.from({ length: n - 1 }, (_, i): Silence[] => {
    const at = anchors[String(i + 2)];
    if (at === undefined) return inner;
    const pause = inner.find((s) => Math.abs(s.end - at) < 0.15);
    return [{ start: pause?.start ?? at, end: at }];
  });
  if (options.some((o) => o === inner) && inner.length < n - 1 - Object.keys(anchors).length)
    throw new Error(
      `Found ${inner.length} pauses but ${n} sentences need ${n - 1}. Leave a clear pause between sentences, or set "anchors" in the plan.`,
    );

  // Choose the ordered set of pauses that keeps the pace most even and favours
  // long pauses, since speakers rest longer between sentences than at commas.
  const longest = Math.max(0.01, ...inner.map((s) => s.end - s.start));
  type State = { cost: number; at: Silence; prev: State | null };
  const cost = (i: number, a: number, b: number) => {
    const t = spoken(a, b);
    return t <= 0 ? Infinity : Math.log(t / (lengths[i]! * rate)) ** 2;
  };
  let states: State[] = [{ cost: 0, at: { start: speechStart, end: speechStart }, prev: null }];
  for (let i = 0; i < n - 1; i++) {
    states = options[i]!.flatMap((at): State[] => {
      let best: State | null = null;
      for (const prev of states) {
        if (at.start <= prev.at.end) continue;
        const c = prev.cost + cost(i, prev.at.end, at.start) + 0.35 * (1 - (at.end - at.start) / longest);
        if (c < (best?.cost ?? Infinity)) best = { cost: c, at, prev };
      }
      return best ? [best] : [];
    });
  }
  let end: State | null = null;
  let total = Infinity;
  for (const s of states) {
    const c = s.cost + cost(n - 1, s.at.end, speechEnd);
    if (c < total) [end, total] = [s, c];
  }
  if (!end) throw new Error('No order of pauses fits the script. Check that the recording matches it, sentence by sentence.');

  const breaks: Silence[] = [];
  for (let s: State | null = end; s?.prev; s = s.prev) breaks.unshift(s.at);
  const spans = sentences.map((_, i) => ({
    start: i ? breaks[i - 1]!.end : speechStart,
    end: i < n - 1 ? breaks[i]!.start : speechEnd,
  }));

  const paces = spans.map((s, i) => spoken(s.start, s.end) / lengths[i]!);
  const typical = [...paces].sort((a, b) => a - b)[Math.floor(n / 2)]!;
  paces.forEach((p, i) => {
    const off = Math.max(p / typical, typical / p);
    if (off > PACE_LIMIT && anchors[String(i + 1)] === undefined)
      throw new Error(
        `Sentence ${i + 1} looks mistimed: its pace is ${off.toFixed(1)}x off the rest. Check the recording against "${sentences[i]}", or pin it with "anchors": {"${i + 1}": seconds}.`,
      );
  });

  // A break placed on a short breath while a clearly longer pause went unused
  // usually means the recording skipped, repeated or reordered something.
  const unused = Math.max(0, ...inner.filter((s) => !breaks.includes(s)).map((s) => s.end - s.start));
  const warnings = breaks.flatMap((b, i) =>
    anchors[String(i + 2)] === undefined && unused > (b.end - b.start) * 1.6
      ? [`The start of sentence ${i + 2} was placed on a short pause while a longer one sits elsewhere. Check it by ear: "${sentences[i + 1]}"`]
      : [],
  );

  const words = spans.flatMap((span, i) => {
    const texts = sentences[i]!.split(' ');
    return phrases(texts, span, inner).flatMap(({ from, to, start, end }) => {
      const list = texts.slice(from, to);
      const total = list.reduce((sum, t) => sum + spokenLength(t), 0);
      const time = spoken(start, end);
      // Turn an amount of speech into a clock time, stepping over pauses that fit no gap between words.
      const clock = (amount: number, afterPause: boolean) => {
        let t = start + amount;
        for (const s of inner)
          if (s.start >= start && s.end <= end && (afterPause ? s.start <= t + 1e-6 : s.start < t - 1e-6)) t += s.end - s.start;
        return t;
      };
      let done = 0;
      return list.map((text): Word => {
        const at = clock((done / total) * time, true);
        done += spokenLength(text);
        return { text, start: at, end: clock((done / total) * time, false), sentence: i };
      });
    });
  });
  return { words, sentences: spans, warnings };
}

type Phrase = { from: number; to: number; start: number; end: number };

/** Pauses inside a sentence fall between words, so each one pins the words around it. The longest goes first, and commas are preferred. */
function phrases(texts: string[], span: SentenceSpan, pauses: Silence[], from = 0): Phrase[] {
  const whole = [{ from, to: from + texts.length, ...span }];
  const within = pauses.filter((s) => s.start > span.start && s.end < span.end).sort((a, b) => b.end - b.start - (a.end - a.start));
  const letters = texts.map(spokenLength);
  const total = letters.reduce((a, b) => a + b, 0);
  const quiet = within.reduce((sum, s) => sum + s.end - s.start, 0);
  const speech = span.end - span.start - quiet;
  for (const pause of within) {
    const before = pause.start - span.start - within.reduce((sum, s) => sum + (s.end <= pause.start ? s.end - s.start : 0), 0);
    let best = { miss: Infinity, at: 0 };
    let done = 0;
    for (let k = 1; k < texts.length; k++) {
      done += letters[k - 1]!;
      // How unevenly the two sides would then be read. Above 1.45 times, the pause is not at this gap.
      const uneven = Math.abs(Math.log(before / done / ((speech - before) / (total - done))));
      if (uneven > Math.log(1.45)) continue;
      const miss = uneven - (/[,;:]$/.test(texts[k - 1]!) ? 0.3 : 0);
      if (miss < best.miss) best = { miss, at: k };
    }
    if (best.at)
      return [
        ...phrases(texts.slice(0, best.at), { start: span.start, end: pause.start }, pauses, from),
        ...phrases(texts.slice(best.at), { start: pause.end, end: span.end }, pauses, from + best.at),
      ];
  }
  return whole;
}
