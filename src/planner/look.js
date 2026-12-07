// What a car's part keys look like in colours. Pure: the same values paint the 3D car and the swatches.

export const rgbOf = (hex) => (hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null);

/** The own colour (nfsu2.xyz) of an item's current choice, or null. `custom` is { [part slot]: { [colour key]: own } }. */
export function ownOf(planner, keys, id, custom) {
  const item = planner.item(id);
  const option = item && planner.current(item, keys);
  return (option && custom?.[item.slots[0]]?.[option.key]) || null;
}

/** The colour an item shows right now, or null; with `custom`, the car's own colour where it has one. */
export function colourOf(planner, keys, id, custom = null) {
  const item = planner.item(id);
  return ownOf(planner, keys, id, custom)?.colour ?? (item ? rgbOf(planner.current(item, keys)?.rgb) : null);
}

const FINISHES = { GLOSS: { mirror: 0.3, metal: 0 }, METAL: { mirror: 0.26, metal: 0.9 }, PEARL: { mirror: 0.45, metal: 0.55 }, CUSTOMPAINT: { mirror: 0.55, metal: 0.75 } };
const finishOf = (name) => FINISHES[name?.match(/^[A-Z]+/)?.[0]] ?? FINISHES.GLOSS;

/** `custom` holds the own colours of the car's savegame by part slot and colour key (nfsu2.xyz); they replace the swatch's colour. */
function paintOf(planner, keys, id, fallback, custom) {
  const option = planner.current(planner.item(id), keys);
  const own = ownOf(planner, keys, id, custom);
  if (own) return { colour: own.colour, ...(own.shimmer ? FINISHES.PEARL : FINISHES.GLOSS), shimmer: own.shimmer };
  const colour = rgbOf(option?.rgb);
  return colour ? { colour, ...finishOf(option.name) } : fallback;
}

// The tint parts carry no colour values: their names say what they are.
const TINTS = { BLACK: [6, 7, 9], GREEN: [20, 70, 40], BLUE: [22, 40, 90], RED: [90, 20, 22], PURPLE: [60, 25, 80], GOLD: [110, 80, 20], BRONZE: [85, 55, 30], SILVER: [105, 112, 120], YELLOW: [110, 100, 20], ORANGE: [110, 60, 15] };
export function tintOf(name) {
  if (!name || name.startsWith('STOCK')) return null;
  const colour = TINTS[Object.keys(TINTS).find((k) => name.includes(k))] ?? TINTS.BLACK;
  const strength = name.startsWith('LIGHT') ? 0.55 : name.startsWith('DARK') ? 0.95 : 0.75;
  return { colour, strength, pearl: name.includes('PEARL') };
}

export function lookOf(planner, keys, custom = null) {
  const body = paintOf(planner, keys, 'paint', { colour: [128, 130, 134], ...FINISHES.GLOSS }, custom);
  const tint = tintOf(planner.current(planner.item('tint'), keys)?.name);
  const neon = colourOf(planner, keys, 'neon', custom);
  // Each neon zone with its colour, brighter than the swatch, and whether it pulses.
  const glow = (id) => {
    const option = planner.current(planner.item(id), keys);
    const colour = colourOf(planner, keys, id, custom);
    return colour && colour.some(Boolean) ? { colour: colour.map((v) => Math.min(255, v * 2)), pulse: / PULSE$/.test(option.name) } : null;
  };
  return {
    body,
    spoiler: paintOf(planner, keys, 'spoilerPaint', body, custom),
    mirror: paintOf(planner, keys, 'mirrorPaint', body, custom),
    roof: paintOf(planner, keys, 'roofPaint', body, custom),
    rim: colourOf(planner, keys, 'rimPaint', custom),
    caliper: colourOf(planner, keys, 'caliperPaint', custom),
    exhaust: colourOf(planner, keys, 'exhaustPaint', custom),
    headlight: colourOf(planner, keys, 'headlightColour', custom),
    audio: paintOf(planner, keys, 'audioPaint', body, custom),
    engine: colourOf(planner, keys, 'enginePaint', custom),
    neons: Object.fromEntries(['neon', 'neonEngine', 'neonCabin', 'neonTrunk'].map((id) => [id, glow(id)])),
    tint,
    neon: neon && neon.some(Boolean) ? neon.map((v) => Math.min(255, v * 2)) : null,
  };
}

/** How one group of triangles is drawn under a look. */
export function groupLook(look, group) {
  const plain = { colour: group.colour ?? [22, 23, 25], mirror: group.mirror, carbon: false };
  switch (group.role) {
    case 'skin': return group.carbon ? { ...plain, colour: [255, 255, 255], mirror: 0.32, carbon: true } : { ...look.body, skin: true };
    case 'spoiler':
    case 'mirror':
    case 'audio':
    case 'roof': return group.carbon ? { ...plain, colour: [255, 255, 255], mirror: 0.32, carbon: true } : { ...look[group.role] };
    case 'rim': return look.rim ? { ...plain, colour: look.rim, metal: 0.35 } : plain;
    case 'caliper': return look.caliper ? { ...plain, colour: look.caliper, mirror: 0.2 } : plain;
    case 'exhaust': return look.exhaust ? { ...plain, colour: look.exhaust, metal: 0.4 } : plain;
    case 'glass': return look.tint ? { colour: look.tint.colour.map((v, i) => v * look.tint.strength + [16, 22, 28][i] * (1 - look.tint.strength)), mirror: look.tint.pearl ? 0.6 : 0.35, metal: look.tint.pearl ? 0.6 : 0 } : plain;
    case 'reflector': return { ...plain, colour: look.headlight ? look.headlight.map((v) => 130 + v * 0.45) : [225, 224, 214], mirror: 0.2 };
    case 'engine': return look.engine ? { ...plain, colour: look.engine, mirror: 0.2 } : plain;
    case 'neon': return { ...plain, colour: look.neons?.[group.zone]?.colour ?? [0, 0, 0], shine: true, pulse: !!look.neons?.[group.zone]?.pulse };
    case 'lamp': return look.headlight ? { ...plain, colour: look.headlight.map((v) => 150 + v * 0.5) } : plain;
    default: return plain;
  }
}

/** The paint with the vinyl layers on it: each vinyl's red, green and blue pick its three colours. */
/** The alpha of the result is the gloss: the paint's, or that of the vinyl lying there. */
export function composeSkin(size, paint, layers, gloss = 255) {
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let o = 0; o < rgba.length; o += 4) {
    rgba[o] = paint[0];
    rgba[o + 1] = paint[1];
    rgba[o + 2] = paint[2];
    rgba[o + 3] = gloss;
  }
  for (const { picture, mask, colours, gloss: own = gloss } of layers) {
    const [a, b, c] = colours;
    for (let y = 0; y < size; y++) {
      const row = Math.floor((y * picture.height) / size) * picture.width;
      for (let x = 0; x < size; x++) {
        const from = (row + Math.floor((x * picture.width) / size)) * 4;
        const p = picture.rgba;
        const cover = mask ? mask.rgba[from] / 255 : Math.max(p[from], p[from + 1], p[from + 2]) / 255;
        if (!cover) continue;
        const to = (y * size + x) * 4;
        rgba[to + 3] += (own - rgba[to + 3]) * cover;
        for (let k = 0; k < 3; k++) {
          const mix = Math.min((p[from] * a[k] + p[from + 1] * b[k] + p[from + 2] * c[k]) / 255, 255);
          rgba[to + k] += (mix - rgba[to + k]) * cover;
        }
      }
    }
  }
  return { width: size, height: size, rgba };
}
