import { z } from 'zod';
import { spareMargin } from '../engines/parallax/camera.ts';

export const CAPTION_FONTS = ['gemunu-700', 'gemunu-800', 'yaldevi-700', 'noto-800'] as const;
const BANNED_MUSIC = /ticking[\s_-]*doomsday/i;

const pose = z.strictObject({ x: z.number(), y: z.number(), zoom: z.number().min(1).max(1.6) });
/** Sentence numbers from script.si.txt, counted from 1. */
const sentences = z.array(z.int().positive()).min(1);
const id = z.string().regex(/^[a-z0-9-]+$/);

/** Atmosphere under the voice, made in code. gainDb is measured from the voice, like the music. */
export const SOUNDS = ['ocean-swell', 'dawn-breeze', 'infrasound-hum', 'earth-rumble', 'arterial-flow', 'hydraulic-hiss', 'enzyme-pulse', 'fibrin-tension', 'gear-ratchet', 'metal-clank', 'cable-snap', 'air-whoosh', 'midnight-resonance', 'crisp-click', 'dread-shimmer'] as const;
const sfx = z
  .array(
    z.strictObject({
      sound: z.enum(SOUNDS),
      gainDb: z.number().max(0).default(-22),
      /** For a sound tied to one moment: when it starts, as a share of the scene, and how many seconds it lasts. */
      from: z.number().min(0).max(0.95).optional(),
      length: z.number().min(0.3).max(20).optional(),
    }),
  )
  .default([]);
/** Instrumental beds that scripts/compose.ts knows how to order. */
export const MUSIC_PRESETS = ['melancholic-cello', 'deep-ocean-abyss', 'minimal-heartbeat-pad', 'tragic-requiem'] as const;

const parallaxScene = z.strictObject({
  id,
  engine: z.literal('parallax'),
  sentences,
  camera: z.strictObject({ from: pose, to: pose }),
  /** Far to near. art names a file in videos/<slug>/art/<scene id>/. */
  layers: z
    .array(
      z.strictObject({
        art: id,
        depth: z.number().min(0).max(1),
        /** Pixels this plane drifts by itself over the scene: birds, a walking herd. */
        travel: z.strictObject({ x: z.number(), y: z.number() }).default({ x: 0, y: 0 }),
        /** Pixels this plane slowly rises and falls: the sea. */
        swell: z.number().min(0).max(40).default(0),
      }),
    )
    .min(2),
  mist: z.number().min(0).max(1).default(0.4),
  mistTone: z.enum(['warm', 'cool']).default('warm'),
  dust: z.number().min(0).max(1).default(0.4),
  sfx,
});

/** Microscopic anatomy: the scenes of src/engines/three/blood/. */
export const BLOOD_MODELS = ['blood-artery', 'blood-fangs', 'blood-enzyme', 'blood-fibrin', 'blood-organs'] as const;
/** Leonardo's machines: the scenes of src/engines/three/davinci/. */
export const DAVINCI_MODELS = ['davinci-codex', 'davinci-screw', 'davinci-tank', 'davinci-knight', 'davinci-parachute', 'davinci-constellation'] as const;
/** The sleeping brain and spinal cord: the scenes of src/engines/three/neuro/. */
export const NEURO_MODELS = ['neuro-awakening', 'neuro-switch', 'neuro-lock', 'neuro-fear', 'neuro-release'] as const;

const threeScene = z.strictObject({
  id,
  engine: z.literal('three'),
  // 3D is reserved for these two purposes. Real places, nature and people are painted.
  purpose: z.enum(['particle-glass-science', 'mechanical-cutaway'], {
    error: '3D scenes must be "particle-glass-science" or "mechanical-cutaway". Paint anything else with the parallax engine.',
  }),
  model: z.enum(['sluice-cutaway', 'infrasound-rings', 'seismic-strata', ...BLOOD_MODELS, ...DAVINCI_MODELS, ...NEURO_MODELS]),
  /** Only the sluice has separate shots. */
  shot: z.enum(['inlet', 'outlet']).optional(),
  sentences,
  sfx,
});

const GEMINI_SPEECH = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
const outName = (ext: string) => z.string().regex(new RegExp(`^[a-z0-9-]+\\.${ext}$`));

export const planSchema = z
  .strictObject({
    slug: id,
    title: z.string().min(1),
    voice: z.strictObject({
      provider: z.enum(['external', 'elevenlabs', 'gemini'], { error: 'The voice provider must be "external" (a human recording), "elevenlabs" or "gemini".' }),
      /** AI voices only: which voice speaks, and how. ElevenLabs takes a voice id and ignores style. */
      name: z.string().min(1).optional(),
      style: z.string().min(1).optional(),
      /** Gemini only: which speech model reads the script. */
      model: z.enum(GEMINI_SPEECH).default('gemini-3.8-flash-tts'),
      /** Speeds up finished per-scene takes without changing their pitch. */
      tempo: z.number().min(1).max(1.1).default(1),
      /** One request for the whole script, or one per scene. Per scene gives exact scene starts. */
      takes: z.enum(['one', 'per-scene']).default('one'),
      /** Seconds of silence between per-scene takes. */
      sceneGap: z.number().min(0.3).max(1.5).default(0.75),
      file: z.string().default('voice.wav'),
      /** Anything quieter than this counts as a pause. */
      silenceDb: z.number().min(-70).max(-15).default(-38),
      anchors: z.record(z.string().regex(/^[1-9]\d*$/), z.number().nonnegative()).default({}),
    }),
    music: z
      .strictObject({ file: z.string(), preset: z.enum(MUSIC_PRESETS).optional(), gainDb: z.number().max(0).default(-18) })
      .refine((m) => !BANNED_MUSIC.test(m.file), { error: 'The "ticking-doomsday" track is banned.' })
      .nullable(),
    captionFont: z.enum(CAPTION_FONTS).default('gemunu-800'),
    /** Most words shown at once. Never fewer than two, unless the sentence is one word. */
    captionMaxWords: z.int().min(2).max(4).default(4),
    /** art names a painting for each platform in art/thumbnail/. Without it, the scene is used. */
    thumbnail: z.strictObject({
      title: z.string().min(1),
      scene: id,
      art: z.strictObject({ shorts: id, tiktok: id }).optional(),
      /** Which moment of the scene to show, 0 to 1. */
      at: z.number().min(0).max(1).optional(),
      /** Prints the title as large as it fits, one word to a line, the last in amber. */
      bigTitle: z.boolean().default(false),
      /** Shows the faint corner watermark instead of the large mark above the title. */
      watermark: z.boolean().default(false),
    }),
    /** Extra copies of the finished files, by name, directly in out/. */
    deliver: z.strictObject({ video: outName('mp4'), shorts: outName('png'), tiktok: outName('png') }).optional(),
    scenes: z.array(z.discriminatedUnion('engine', [parallaxScene, threeScene])).min(1),
  })
  .superRefine((plan, ctx) => {
    if ((plan.voice.provider === 'external') === (plan.voice.name !== undefined))
      ctx.addIssue({ code: 'custom', path: ['voice', 'name'], message: 'An AI voice must be named, and a human recording must not be.' });
    const order = plan.scenes.flatMap((s) => s.sentences);
    if (order.some((n, i) => n !== i + 1))
      ctx.addIssue({ code: 'custom', path: ['scenes'], message: `Scenes must cover sentences 1, 2, 3... in order, once each. Found: ${order.join(', ')}` });
    if (new Set(plan.scenes.map((s) => s.id)).size !== plan.scenes.length)
      ctx.addIssue({ code: 'custom', path: ['scenes'], message: 'Two scenes share an id.' });
    if (!plan.scenes.some((s) => s.id === plan.thumbnail.scene))
      ctx.addIssue({ code: 'custom', path: ['thumbnail', 'scene'], message: `No scene is called "${plan.thumbnail.scene}".` });
    plan.scenes.forEach((s, i) => {
      if (s.engine === 'three') {
        const sluice = s.model === 'sluice-cutaway';
        if (sluice !== (s.shot !== undefined)) ctx.addIssue({ code: 'custom', path: ['scenes', i, 'shot'], message: 'The sluice needs a shot, and no other model has one.' });
        const mechanical = sluice || (DAVINCI_MODELS as readonly string[]).includes(s.model);
        if (mechanical !== (s.purpose === 'mechanical-cutaway')) ctx.addIssue({ code: 'custom', path: ['scenes', i, 'purpose'], message: `"${s.model}" does not match the purpose "${s.purpose}".` });
        return;
      }
      s.layers.forEach((l) => {
        const spare = spareMargin(s.camera, l.depth, l);
        if (spare < 0)
          ctx.addIssue({
            code: 'custom',
            path: ['scenes', i, 'camera'],
            message: `Scene "${s.id}": the camera would show the edge of layer "${l.art}" by ${Math.ceil(-spare)}px. Move it less or zoom in.`,
          });
      });
    });
  });

export type Plan = z.infer<typeof planSchema>;
export type Scene = Plan['scenes'][number];
export type ParallaxSceneSpec = Extract<Scene, { engine: 'parallax' }>;
export type ThreeSceneSpec = Extract<Scene, { engine: 'three' }>;

export function parsePlan(json: unknown): Plan {
  const result = planSchema.safeParse(json);
  if (result.success) return result.data;
  throw new Error(`The plan is not valid:\n${result.error.issues.map((i) => `  - ${i.path.join('.') || 'plan'}: ${i.message}`).join('\n')}`);
}

/** One sentence per line. Blank lines and lines starting with # are ignored. */
export function parseScript(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/[ \t]+/g, ' '))
    .filter((l) => l && !l.startsWith('#'));
  lines.forEach((l, i) => {
    if (/\d/.test(l)) throw new Error(`Sentence ${i + 1} contains digits. Write numbers as spoken words so timing stays right.`);
  });
  return lines;
}
