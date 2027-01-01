import { AbsoluteFill, Freeze, Img, staticFile } from 'remotion';
import { captionOutline } from '../../brand/src/caption-outline.mjs';
import { brand, captionStyle, fontById, safe } from '../brand.ts';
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

/** The same for bigTitle, where the words fill the width. */
const BIG = {
  shorts: { left: 62, top: 96, width: 956 },
  tiktok: { left: 56, top: 110, width: safe.tiktok.clearArea.w - 90 },
};
/** The largest size at which every line fits the width, up to a limit. */
function fitted(lines: string[], font: string, width: number) {
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = font;
  return Math.min(330, ...lines.map((l) => (width / pen.measureText(l).width) * 100));
}

/** Length given to a scene when the plan picks a moment from it. */
export const HELD = 280;

export function Thumbnail({ plan, art, platform }: ThumbnailProps) {
  const font = fontById(brand.sinhalaTypography.defaultThumbnailTitle);
  const { at, watermark, bigTitle } = plan.thumbnail;
  const ready = useFonts([font, fontById('noto-800')]);
  const scene = plan.scenes.find((s) => s.id === plan.thumbnail.scene)!;
  const t = TITLE[platform];
  const painting = plan.thumbnail.art && art[`thumbnail/${plan.thumbnail.art[platform]}`];
  if (!ready) return null;
  const lines = bigTitle ? plan.thumbnail.title.split(' ') : [];
  const big = bigTitle ? fitted(lines, `${font.weight} 100px '${font.family}'`, BIG[platform].width) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {painting ? (
        <Img src={staticFile(painting)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <Freeze frame={at === undefined ? 86 : Math.round(at * (HELD - 1))}>
          <AbsoluteFill style={at === undefined ? { transform: 'translateY(210px) scale(1.24)' } : undefined}>
            <SceneView scene={scene} frames={at === undefined ? 100 : HELD} art={art} labels={false} poster={platform} />
          </AbsoluteFill>
        </Freeze>
      )}
      {!bigTitle && <AbsoluteFill style={{ background: 'linear-gradient(rgba(6,8,12,.92), rgba(6,8,12,.5) 30%, transparent 46%)' }} />}
      {watermark ? (
        <Img src={staticFile('omnis-watermark.svg')} style={{ position: 'absolute', left: safe.watermark.x, top: safe.watermark.y, height: safe.watermark.iconHeight }} />
      ) : (
        <Img src={staticFile('omnis-mark.svg')} style={{ position: 'absolute', left: t.left, top: t.top - 130, height: 100 }} />
      )}
      {bigTitle ? (
        <div id="title" style={{ position: 'absolute', left: BIG[platform].left, top: BIG[platform].top, whiteSpace: 'nowrap', fontFamily: `'${font.family}'`, fontWeight: font.weight, fontSize: big, lineHeight: 0.98 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ position: 'relative', color: i === lines.length - 1 ? captionStyle.activeFill : captionStyle.fill, textShadow: captionOutline(14, captionStyle.strokeColor, '0 14px 50px rgba(0,0,0,.95), 0 0 110px rgba(0,0,0,.8)') }}>
              {line}
            </div>
          ))}
        </div>
      ) : (
        <div
          id="title"
          style={{ position: 'absolute', left: t.left, top: t.top, width: t.width, color: captionStyle.fill, fontFamily: `'${font.family}'`, fontWeight: font.weight, fontSize: t.size, lineHeight: 1.16, textWrap: 'balance', textShadow: captionOutline(9, captionStyle.strokeColor, '0 8px 40px rgba(0,0,0,.7)') }}
        >
          {plan.thumbnail.title}
        </div>
      )}
    </AbsoluteFill>
  );
}
