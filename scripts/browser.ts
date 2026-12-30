// How every script starts the browser that draws the frames.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

function findBrowser(): string | null {
  const dir = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
  const shell = existsSync(dir) && readdirSync(dir).find((d) => d.startsWith('chromium_headless_shell-'));
  const file = shell && path.join(dir, shell, 'chrome-headless-shell-linux64/chrome-headless-shell');
  return file && existsSync(file) ? file : null; // null: Remotion downloads its own
}
// Software WebGL: slower than a GPU, but identical on every machine.
// The bloodstream scenes take a while to appear when several tabs start at once.
export const engine = { browserExecutable: findBrowser(), chromiumOptions: { gl: 'swangle' as const }, logLevel: 'error' as const, timeoutInMilliseconds: 180_000 };
