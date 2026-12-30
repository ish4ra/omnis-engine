import { ParallaxScene, type ArtFiles } from './engines/parallax/ParallaxScene.tsx';
import { BloodScene } from './engines/three/blood/BloodScene.tsx';
import { DavinciScene, isDavinci } from './engines/three/davinci/DavinciScene.tsx';
import { InfrasoundWaves } from './engines/three/InfrasoundWaves.tsx';
import { SeismicStrata } from './engines/three/SeismicStrata.tsx';
import { SluiceCutaway } from './engines/three/SluiceCutaway.tsx';
import type { Scene } from './plan/schema.ts';

export function SceneView({ scene, frames, art, labels }: { scene: Scene; frames: number; art: ArtFiles; labels?: boolean }) {
  if (scene.engine === 'parallax') return <ParallaxScene scene={scene} frames={frames} art={art} />;
  if (scene.model === 'infrasound-rings') return <InfrasoundWaves frames={frames} labels={labels} />;
  if (scene.model === 'seismic-strata') return <SeismicStrata frames={frames} labels={labels} />;
  if (isDavinci(scene.model)) return <DavinciScene model={scene.model} frames={frames} labels={labels} />;
  if (scene.model !== 'sluice-cutaway') return <BloodScene model={scene.model} frames={frames} labels={labels} />;
  return <SluiceCutaway shot={scene.shot!} frames={frames} labels={labels} />;
}
