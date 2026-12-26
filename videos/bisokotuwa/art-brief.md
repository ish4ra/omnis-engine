# Artwork brief: බිසෝකොටුව

21 planes across five painted scenes.

**Decision by the owner:** the pilot uses the flat painted artwork made in code by `scripts/paint-art.ts`. No AI images were generated. The style prompt and style frame below are kept only in case the scenes are ever repainted with an image model.

## Style prompt, unused for the pilot
> Painterly gouache and oil illustration, visible confident brushwork, cinematic low light, restrained palette of deep blue-black, warm ochre and muted green, one warm amber light source, soft atmospheric depth, serious documentary tone. No text, no lettering, no logos, no borders, no modern objects.

## Technical rules
- 9:16 portrait at 2K, then fitted to 1404x2496 WebP with `npm run art`.
- Every plane except the farthest has a transparent background, and runs past any frame edge it touches.
- Subjects sit 20-55% down the frame. Captions cover the area below, so keep it dark and quiet.
- Light comes from the same side in every plane of a scene.
- People wear plain wrapped cloth of ancient Sri Lanka. No armour, crowns or invented costume. Faces are turned away or in shadow.
- No sluice gate or lifting gear anywhere: none survives, so none is shown.

## Style frame, unused for the pilot
Scene `01-reservoir` as one finished painting: a vast ancient Sri Lankan reservoir at dusk, low blue hills, amber light on the water, a grassy earth embankment sweeping in from the left, dark tree branches framing the upper right.

## Planes, far to near
| Scene | Planes |
|---|---|
| `01-reservoir` | `sky` dusk sky with a low amber glow; `hills` distant dry-zone hills; `water` broad still water with a path of light; `bund` earth embankment from the left with small trees; `near` dark branches upper right and reeds below |
| `02-pressure` | `deep` underwater view, pale green surface falling to black; `rays` soft shafts of light; `bund` submerged earth and stone slope rising to the right; `near` dark water weed along the bottom |
| `05-builders` | `sky` warm dawn haze and a far ridge; `wall` unfinished wall of large fitted stone blocks on an earth ramp; `people` four workers, two pushing a block, one chiselling, one directing; `near` dark cut stones and grass |
| `06-parker` | `jungle` misty green forest light; `trees` two tall dark trunks with hanging leaves; `ruin` overgrown rectangular stone-lined well, with an unnamed late-Victorian surveyor holding a lantern, seen from behind; `near` dark ferns and undergrowth |
| `07-fields` | `sky` clear golden sunrise; `hills` low hills and a dark tree line; `fields` green paddy with narrow earth ridges and a bright water channel; `near` rice stalks in shadow |
