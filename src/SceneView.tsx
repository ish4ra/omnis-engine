import { ParallaxScene, type ArtFiles } from './engines/parallax/ParallaxScene.tsx';
import { SluiceCutaway } from './engines/three/SluiceCutaway.tsx';
import type { Scene } from './plan/schema.ts';

export function SceneView({ scene, frames, art, labels }: { scene: Scene; frames: number; art: ArtFiles; labels?: boolean }) {
  return scene.engine === 'parallax' ? (
    <ParallaxScene scene={scene} frames={frames} art={art} />
  ) : (
    <SluiceCutaway shot={scene.shot} frames={frames} labels={labels} />
  );
}
