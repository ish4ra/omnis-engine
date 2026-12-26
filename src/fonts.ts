import { continueRender, delayRender, staticFile } from 'remotion';
import { useEffect, useState } from 'react';

const loaded = new Map<string, Promise<void>>();

function load(family: string, weight: number, file: string) {
  const key = `${family}-${weight}`;
  if (!loaded.has(key)) {
    const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight: String(weight) });
    loaded.set(key, face.load().then((f) => void document.fonts.add(f)));
  }
  return loaded.get(key)!;
}

/** Holds the frame until every font is ready. A font that fails stops the render. */
export function useFonts(fonts: { family: string; weight: number; file: string }[]): boolean {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading fonts'));
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    Promise.all(fonts.map((f) => load(f.family, f.weight, f.file))).then(
      () => {
        setReady(true);
        continueRender(handle);
      },
      (e: unknown) => setError(new Error(`A font failed to load: ${String(e)}`)),
    );
    // Fonts are fixed for the life of a composition.
  }, [handle]);
  if (error) throw error;
  return ready;
}
