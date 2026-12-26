import config from '../brand/brand-config.json' with { type: 'json' };

export const brand = config;
export const palette = config.concepts[config.activeConcept as 'a' | 'b' | 'c'].palette;
export const safe = config.safeZones.vertical_1080x1920;
export const captionStyle = config.sinhalaTypography.caption;

export function fontById(id: string) {
  const f = config.sinhalaTypography.fonts.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown font "${id}".`);
  return f;
}
