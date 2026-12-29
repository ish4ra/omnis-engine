import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spareMargin } from '../src/engines/parallax/camera.ts';
import { parsePlan, parseScript } from '../src/plan/schema.ts';

const still = { from: { x: 0, y: 0, zoom: 1 }, to: { x: 40, y: 0, zoom: 1.08 } };
const good = () => ({
  slug: 'demo',
  title: 'නම',
  voice: { provider: 'external' } as Record<string, unknown>,
  music: null as unknown,
  captionFont: 'gemunu-800',
  thumbnail: { title: 'නම', scene: 'one' },
  scenes: [
    { id: 'one', engine: 'parallax', sentences: [1], camera: still, layers: [{ art: 'sky', depth: 0 }, { art: 'near', depth: 1 }] },
    { id: 'two', engine: 'three', purpose: 'mechanical-cutaway', model: 'sluice-cutaway', shot: 'inlet', sentences: [2, 3] },
  ] as Record<string, unknown>[],
});
const rejects = (change: (p: ReturnType<typeof good>) => void, why: RegExp) => {
  const p = good();
  change(p);
  assert.throws(() => parsePlan(p), why);
};

test('a valid plan passes and defaults to Gemunu 800', () => {
  const { captionFont: _, ...rest } = good();
  assert.equal(parsePlan(rest).captionFont, 'gemunu-800');
});
test('AI voices must be named, and human recordings must not be', () => {
  for (const provider of ['elevenlabs', 'gemini']) {
    rejects((p) => (p.voice = { provider }), /must be named/);
    assert.equal(parsePlan({ ...good(), voice: { provider, name: 'Someone' } }).voice.name, 'Someone');
  }
  rejects((p) => (p.voice.name = 'Someone'), /must not be/);
});
test('unknown voice providers are refused', () => rejects((p) => (p.voice = { provider: 'robot', name: 'x' }), /voice provider must be/));
test('3D is refused for anything but its two purposes', () => rejects((p) => (p.scenes[1]!.purpose = 'landmark'), /Paint anything else/));
test('ticking-doomsday music is refused in any spelling', () => {
  for (const file of ['ticking-doomsday.mp3', 'Ticking Doomsday v2.wav', 'ticking_doomsday.flac'])
    rejects((p) => (p.music = { file }), /banned/);
});
test('a camera move that exposes a layer edge is refused', () =>
  rejects((p) => (p.scenes[0]!.camera = { from: still.from, to: { x: 400, y: 0, zoom: 1 } }), /edge of layer "near"/));
test('sentences must be covered once, in order', () => {
  rejects((p) => (p.scenes[1]!.sentences = [3]), /in order/);
  rejects((p) => (p.scenes[1]!.sentences = [1, 2]), /in order/);
});
test('unknown fonts and unknown fields are refused', () => {
  rejects((p) => (p.captionFont = 'arial'), /captionFont/);
  rejects((p) => ((p as Record<string, unknown>).tts = true), /tts/);
});
test('a far layer has more spare room than a near one', () => assert.ok(spareMargin(still, 0.1) > spareMargin(still, 1) - 200));
test('script parsing keeps text exact and refuses digits', () => {
  assert.deepEqual(parseScript('# note\n\nශ්‍රී  ලංකාව\n'), ['ශ්‍රී ලංකාව']);
  assert.throws(() => parseScript('1909 දී'), /spoken words/);
});

const science = { id: 'two', engine: 'three', purpose: 'particle-glass-science', model: 'infrasound-rings', sentences: [2, 3] };
test('science models need no shot, and only the sluice may have one', () => {
  assert.equal(parsePlan({ ...good(), scenes: [good().scenes[0], science] }).scenes[1]!.id, 'two');
  rejects((p) => (p.scenes[1] = { ...science, shot: 'inlet' }), /shot/);
  rejects((p) => delete p.scenes[1]!.shot, /shot/);
  rejects((p) => (p.scenes[1] = { ...science, purpose: 'mechanical-cutaway' }), /does not match the purpose/);
});
test("a plane's own movement counts towards the edge check", () => {
  const move = (extra: object) => (p: ReturnType<typeof good>) => (p.scenes[0]!.layers = [{ art: 'sky', depth: 0 }, { art: 'near', depth: 1, ...extra }]);
  rejects(move({ travel: { x: -260, y: 0 } }), /edge of layer "near"/);
  assert.ok(spareMargin(still, 1, { travel: { x: 0, y: 0 }, swell: 30 }) <= spareMargin(still, 1));
});
test('delivered files are plain names in out/', () =>
  rejects((p) => ((p as Record<string, unknown>).deliver = { video: '../x.mp4', shorts: 'a.png', tiktok: 'b.png' }), /deliver/));
test('blood scenes are glass-and-particle science, never a mechanical cutaway', () => {
  const blood = { ...science, model: 'blood-fibrin' };
  assert.equal(parsePlan({ ...good(), scenes: [good().scenes[0], blood] }).scenes[1]!.id, 'two');
  rejects((p) => (p.scenes[1] = { ...blood, purpose: 'mechanical-cutaway' }), /does not match the purpose/);
});
test('an effect may be tied to one moment, and a thumbnail to one frame', () => {
  const plan = parsePlan({ ...good(), thumbnail: { title: 'නම', scene: 'one', at: 0.7, watermark: true }, scenes: [good().scenes[0], { ...science, sfx: [{ sound: 'hydraulic-hiss', from: 0.3, length: 3 }] }] });
  assert.deepEqual(plan.scenes[1]!.sfx, [{ sound: 'hydraulic-hiss', gainDb: -22, from: 0.3, length: 3 }]);
  assert.equal(plan.thumbnail.at, 0.7);
  rejects((p) => (p.scenes[1] = { ...science, sfx: [{ sound: 'hydraulic-hiss', from: 1.4 }] }), /sfx/);
});
test('a thumbnail may have its own 3D picture, and its accent must end the title', () => {
  const thumbnail = { title: 'ලේ ජෙලි වෙන විෂ!', accent: 'විෂ!', scene: 'one', model: 'viper-strike' };
  assert.equal(parsePlan({ ...good(), thumbnail }).thumbnail.model, 'viper-strike');
  assert.throws(() => parsePlan({ ...good(), thumbnail: { ...thumbnail, accent: 'ලේ' } }), /last words/);
  assert.throws(() => parsePlan({ ...good(), thumbnail: { ...thumbnail, model: 'cobra' } }));
});
