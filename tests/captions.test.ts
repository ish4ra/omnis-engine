import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { align } from '../src/captions/align.ts';
import { chunk } from '../src/captions/chunk.ts';
import { clusters, spokenLength } from '../src/captions/clusters.ts';
import { findSilences, joinTakes, prepareVoice, probe, trimTake } from '../scripts/audio.ts';
import { toneTrack, type ToneOptions } from '../scripts/tone.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'omnis-'));
const script = [
  'ක්‍රිස්තු වර්ෂ පස්වෙනි සියවසේ හෙළ ඉංජිනේරු තාක්ෂණය අදටත් ජීවමානයි.',
  'වතුර ගැඹුරු වෙන්න වෙන්න, පතුලේ පීඩනයත් වැඩි වෙනවා.',
  'ශ්‍රී ලංකාවේ විද්‍යාව.',
  'ඊට පස්සේ, ගල් උමගක් දිගේ කුඹුරු පැත්තට ගලාගෙන යනවා.',
];

test('conjuncts count as one letter', () => {
  assert.deepEqual(clusters('ක්‍රි'), ['ක්‍රි']);
  assert.deepEqual(clusters('ශ්‍රී'), ['ශ්‍රී']);
  assert.deepEqual(clusters('විද්‍යාව'), ['වි', 'ද්‍යා', 'ව']);
  assert.equal(spokenLength('වෙන්න,'), 3 + 0);
});

test('clusters never lose or change a character', () => {
  for (const s of script) assert.equal(clusters(s).join(''), s);
});

const run = (name: string, options: ToneOptions, anchors?: Record<string, number>, sentences = script) => {
  const file = path.join(dir, `${name}.wav`);
  const truth = toneTrack(sentences, file, options);
  return { truth, got: align({ sentences, silences: findSilences(file, -38), duration: truth.duration, anchors }) };
};

test('caption words joined together are exactly the script', () => {
  const { got } = run('exact', {});
  script.forEach((s, i) => assert.equal(got.words.filter((w) => w.sentence === i).map((w) => w.text).join(' '), s));
  assert.equal(chunk(got.words).flatMap((c) => c.words.map((w) => w.text)).join(' '), script.join(' '));
});

test('sentence starts land within 0.15s of the truth, even with uneven pace and pauses', () => {
  const { truth, got } = run('uneven', {
    pace: (i) => [0.15, 0.19, 0.17, 0.14][i]!,
    gap: (i) => [0.4, 0.8, 0.35][i]!,
    comma: 0.3,
  });
  assert.deepEqual(got.warnings, []);
  script.forEach((_, i) => {
    const real = truth.words.find((w) => w.sentence === i)!.start;
    assert.ok(Math.abs(got.sentences[i]!.start - real) < 0.15, `sentence ${i + 1}: ${got.sentences[i]!.start} vs ${real}`);
  });
  got.words.forEach((w, i) => assert.ok(Math.abs(w.start - truth.words[i]!.start) < 0.15, `word ${w.text}`));
});

test('a pause inside a sentence falls between two words, at the comma when there is one', () => {
  // The first half is read slowly and the second quickly, so letters alone would miss the comma.
  const { words } = align({ sentences: ['වතුර ගැඹුරු වෙන්න, පීඩනය වැඩි වෙනවා.'], silences: [{ start: 2, end: 2.5 }], duration: 4.2 });
  assert.ok(Math.abs(words[2]!.end - 2) < 1e-6 && Math.abs(words[3]!.start - 2.5) < 1e-6, JSON.stringify(words));
});

test('word times run forward without overlap', () => {
  const { words } = run('order', {}).got;
  words.forEach((w, i) => {
    assert.ok(w.end > w.start);
    if (i) assert.ok(w.start >= words[i - 1]!.end - 1e-6);
  });
});

test('a recording without enough pauses is refused, and anchors fix it', () => {
  const flat = { gap: () => 0.02, comma: 0 };
  assert.throws(() => run('flat', flat), /pauses/);
  const file = path.join(dir, 'flat2.wav');
  const truth = toneTrack(script, file, flat);
  const starts = Object.fromEntries(script.map((_, i) => [String(i + 1), truth.words.find((w) => w.sentence === i)!.start]));
  const got = align({ sentences: script, silences: findSilences(file, -38), duration: truth.duration, anchors: starts });
  assert.ok(Math.abs(got.sentences[3]!.start - starts['4']!) < 1e-6);
});

test('a sentence missing from the recording is reported, not guessed', () => {
  const file = path.join(dir, 'missing.wav');
  const truth = toneTrack([script[0]!, script[1]!, 'වැව.', script[3]!], file);
  const claimed = [script[0]!, script[1]!, script[0]!, script[3]!];
  assert.throws(() => align({ sentences: claimed, silences: findSilences(file, -38), duration: truth.duration }), /mistimed|No order/);
});

test('a break placed on a breath while a long pause goes unused raises a warning', () => {
  const silences = [
    { start: 0, end: 0.4 },
    { start: 3.9, end: 4.1 },
    { start: 5.9, end: 6.7 },
    { start: 9, end: 10 },
  ];
  const got = align({ sentences: ['වතුර ගැඹුරු වෙන්න වෙන්න පතුලේ පීඩනයත් වැඩි වෙනවා.', script[1]!], silences, duration: 10 });
  assert.equal(got.sentences[1]!.start, 4.1);
  assert.match(got.warnings.join(), /sentence 2/);
});

test('a prepared voice keeps its pauses', () => {
  const file = path.join(dir, 'raw.wav');
  const truth = toneTrack(script, file, { lead: 2.5, tail: 3 });
  const out = path.join(dir, 'prepared.wav');
  prepareVoice(file, out, -38);
  const silences = findSilences(out, -38);
  const got = align({ sentences: script, silences, duration: truth.duration - 5.5 + 1.6 });
  const shift = truth.words[0]!.start - 0.4;
  script.forEach((_, i) => {
    const real = truth.words.find((w) => w.sentence === i)!.start - shift;
    assert.ok(Math.abs(got.sentences[i]!.start - real) < 0.15, `sentence ${i + 1}: ${got.sentences[i]!.start} vs ${real}`);
  });
});

test('a plan can keep captions to 2-3 words, and no word is ever left alone', () => {
  const long = [...script, 'වචන පහක් තියෙන කෙටි වාක්‍යයක්.', 'අන්තර්ජාතිකකරණයවූ ඉන්ෆ්‍රාසවුන්ඩ් සංඛ්‍යාතයකින්.'];
  const groups = chunk(run('three', {}, undefined, long).got.words, 3);
  for (const c of groups) assert.ok(c.words.length === 2 || c.words.length === 3, c.words.map((w) => w.text).join(' '));
});

test('scenes recorded as separate takes start exactly where they were joined', () => {
  const files = [[script[0]!, script[1]!], [script[2]!], [script[3]!]].map((lines, i) => {
    const file = path.join(dir, `take${i}.wav`);
    toneTrack(lines, file, { lead: 0.9, tail: 0.7, pace: () => 0.14 + i * 0.03 });
    trimTake(file, file, -38);
    return file;
  });
  const joined = path.join(dir, 'joined.wav');
  const starts = joinTakes(files, joined, 0.75);
  const prepared = path.join(dir, 'joined-prepared.wav');
  prepareVoice(joined, prepared, -38);
  const silences = findSilences(prepared, -38);
  const shift = silences[0]!.end;
  const got = align({ sentences: script, silences, duration: probe(prepared).duration, anchors: { '3': starts[1]! + shift, '4': starts[2]! + shift } });
  for (const [sentence, take] of [[2, 1], [3, 2]] as const) {
    assert.ok(Math.abs(got.sentences[sentence]!.start - (starts[take]! + shift)) < 0.02);
    assert.ok(silences.some((s) => Math.abs(s.end - got.sentences[sentence]!.start) < 0.05), 'speech really starts there');
  }
});

test('caption groups hold 2-4 words and never cross a sentence', () => {
  for (const c of chunk(run('chunks', {}).got.words)) {
    assert.ok(c.words.length >= 2 && c.words.length <= 4, c.words.map((w) => w.text).join(' '));
    assert.equal(new Set(c.words.map((w) => w.sentence)).size, 1);
  }
});
