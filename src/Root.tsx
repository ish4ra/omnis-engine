import { Composition } from 'remotion';
import { Cinema } from './engines/three/blood/Cinema.tsx';
import { buildPoster, type Poster } from './engines/three/davinci/poster.ts';
import { HELD, Thumbnail, type ThumbnailProps } from './thumbnails/Thumbnail.tsx';
import { FPS } from './timeline.ts';
import { Video, type VideoProps } from './Video.tsx';

// Real props always come from scripts/omnis.ts, which validates them first.
const empty = {} as never;

/** One machine for a thumbnail, lit or as a white shape. Used only by scripts/poster.ts. */
const PosterShot = ({ name, matte }: { name: Poster; matte: boolean }) => <Cinema build={() => buildPoster(name, matte)} frames={1} />;

export function Root() {
  return (
    <>
      <Composition
        id="video"
        component={Video}
        width={1080}
        height={1920}
        fps={FPS}
        durationInFrames={1}
        defaultProps={empty as VideoProps}
        calculateMetadata={({ props }) => ({ durationInFrames: props.timeline?.frames ?? 1 })}
      />
      <Composition
        id="thumbnail"
        component={Thumbnail}
        width={1080}
        height={1920}
        fps={FPS}
        durationInFrames={1}
        defaultProps={empty as ThumbnailProps}
        // Remotion never freezes past the end, so a chosen moment needs that many frames to exist.
        calculateMetadata={({ props }) => ({ durationInFrames: props.plan?.thumbnail.at === undefined ? 1 : HELD })}
      />
      <Composition id="poster" component={PosterShot} width={1080} height={1920} fps={FPS} durationInFrames={1} defaultProps={{ name: 'robot', matte: false }} />
    </>
  );
}
