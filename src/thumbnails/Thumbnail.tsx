import { AbsoluteFill, Freeze, Img, staticFile } from 'remotion';
import { captionOutline } from '../../brand/src/caption-outline.mjs';
import { brand, captionStyle, fontById, safe } from '../brand.ts';
import { Cinema } from '../engines/three/blood/Cinema.tsx';
import { buildViper, VIPER_VIEWS } from '../engines/three/blood/viper.ts';
import type { ArtFiles } from '../engines/parallax/ParallaxScene.tsx';
import { useFonts } from '../fonts.ts';
import type { Plan } from '../plan/schema.ts';
import { SceneView } from '../SceneView.tsx';

export type ThumbnailProps = { plan: Plan; art: ArtFiles; platform: 'shorts' | 'tiktok' };

/** Title box per platform. TikTok also crops covers to 3:4 in the profile grid. */
const TITLE = {
  shorts: { left: 70, top: 250, width: 940, size: 190 },
  tiktok: { left: 60, top: 300, width: safe.tiktok.clearArea.w - 80, size: 152 },
};

/** A picture made for the thumbnail leaves the top dark, so the title can be far larger. */
const BIG = {
  shorts: { left: 60, top: 108, width: 980, size: 262, accent: 338 },
  tiktok: { left: 60, top: 244, width: safe.tiktok.clearArea.w - 60, size: 218, accent: 284 },
};

/** Length given to a scene when the plan picks a moment from it. */
export const HELD = 280;

export function Thumbnail({ plan, art, platform }: ThumbnailProps) {
  const font = fontById(brand.sinhalaTypography.defaultThumbnailTitle);
  const { at, watermark, model, accent } = plan.thumbnail;
  const ready = useFonts([font, fontById('noto-800')]);
  const scene = plan.scenes.find((s) => s.id === plan.thumbnail.scene)!;
  const t = model ? BIG[platform] : TITLE[platform];
  const plain = accent ? plan.thumbnail.title.slice(0, -accent.length) : plan.thumbnail.title;
  const painting = plan.thumbnail.art && art[`thumbnail/${plan.thumbnail.art[platform]}`];
  if (!ready) return null;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {model === 'viper-strike' ? (
        <Cinema build={() => buildViper(VIPER_VIEWS[platform])} frames={1} />
      ) : painting ? (
        <Img src={staticFile(painting)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <Freeze frame={at === undefined ? 86 : Math.round(at * (HELD - 1))}>
          <AbsoluteFill style={at === undefined ? { transform: 'translateY(210px) scale(1.24)' } : undefined}>
            <SceneView scene={scene} frames={at === undefined ? 100 : HELD} art={art} labels={false} />
          </AbsoluteFill>
        </Freeze>
      )}
      {!model && <AbsoluteFill style={{ background: 'linear-gradient(rgba(6,8,12,.92), rgba(6,8,12,.5) 30%, transparent 46%)' }} />}
      {watermark ? (
        <Img src={staticFile('omnis-watermark.svg')} style={{ position: 'absolute', left: safe.watermark.x, top: safe.watermark.y, height: safe.watermark.iconHeight }} />
      ) : (
        <Img src={staticFile('omnis-mark.svg')} style={{ position: 'absolute', left: t.left, top: t.top - 130, height: 100 }} />
      )}
      <div
        id="title"
        style={{ position: 'absolute', left: t.left, top: t.top, width: t.width, color: captionStyle.fill, fontFamily: `'${font.family}'`, fontWeight: font.weight, fontSize: t.size, lineHeight: model ? 0.98 : 1.16, textWrap: 'balance', textShadow: captionOutline(9, captionStyle.strokeColor, '0 8px 40px rgba(0,0,0,.7)') }}
      >
        {plain}
        {accent && <span style={{ color: captionStyle.activeFill, fontSize: model ? BIG[platform].accent : undefined }}>{accent}</span>}
      </div>
    </AbsoluteFill>
  );
}
