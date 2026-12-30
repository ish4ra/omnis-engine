import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speak, speechRequest } from '../scripts/speak.ts';

const voice = (provider: 'external' | 'elevenlabs' | 'gemini') => ({ provider, name: 'V', model: 'gemini-3.8-flash-tts' as const, tempo: 1, takes: 'one' as const, sceneGap: 0.75, file: 'voice.wav', silenceDb: -38, anchors: {} });
const script = ['ශ්‍රී ලංකාව.', 'මහා වැව.'];
const answer = (body: BodyInit, status = 200) => (async () => new Response(body, { status })) as typeof fetch;

test('both services get the script word for word', () => {
  for (const provider of ['elevenlabs', 'gemini'] as const)
    assert.ok(JSON.stringify(speechRequest(voice(provider), script, 'k').body).includes(JSON.stringify(script.join('\n\n'))));
});
test('a human recording is never generated', () => assert.throws(() => speechRequest(voice('external'), script, 'k'), /human recording/));
test('audio is read from each kind of reply', async () => {
  const data = Buffer.from('sound').toString('base64');
  const reply = JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', data }] }] });
  assert.equal(String(await speak(voice('gemini'), script, 'k', answer(reply))), 'sound');
  assert.equal(String(await speak(voice('elevenlabs'), script, 'k', answer('sound'))), 'sound');
  await assert.rejects(speak(voice('gemini'), script, 'k', answer('{}')), /without any audio/);
});
test('a refusal is reported without showing the key', async () =>
  assert.rejects(speak(voice('gemini'), script, 'SECRET', answer('bad key SECRET', 403)), (e: Error) => /refused \(403\)/.test(e.message) && !e.message.includes('SECRET')));
