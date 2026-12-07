// Own colours (Underground 2 Revived): any colour for a paint, with an optional second one that shimmers. They are kept
// as { [part slot]: { [colour key]: { colour: [r, g, b], shimmer: [r, g, b] | null, flag } } }: the colour replaces the
// stock colour of that key on that car, which is how nfsu2.xyz keeps them. In the planner's own state a colour that
// is null takes a colour of the savegame away.
import { LOOK_SLOTS } from './model.js';

const isRgb = (value) => Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
const isKey = (value) => Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
const MAX_COLOURS = 40;

/** What of `found` can be own colours: known look slots, 32 bit keys, colours of three bytes. `nulls` keeps the removals. */
export function cleanOwn(found, nulls = false) {
  const out = {};
  let count = 0;
  if (typeof found !== 'object' || found === null || Array.isArray(found)) return out;
  for (const [slot, keys] of Object.entries(found)) {
    if (!LOOK_SLOTS.includes(Number(slot)) || typeof keys !== 'object' || keys === null) continue;
    for (const [key, own] of Object.entries(keys)) {
      if (count >= MAX_COLOURS || !isKey(Number(key))) continue;
      if (own === null && nulls) (out[slot] ??= {})[key] = null;
      else if (own && isRgb(own.colour) && (own.shimmer == null || isRgb(own.shimmer))) {
        (out[slot] ??= {})[key] = { colour: own.colour, shimmer: own.shimmer ?? null, flag: Number.isInteger(own.flag) && own.flag >= 0 && own.flag <= 3 ? own.flag : 0 };
      } else continue;
      count++;
    }
  }
  return out;
}

/** The colours as a list, to put into a design or a plan: [slot, key, colour, shimmer, flag]. Removals are left out. */
export const ownToList = (own) => Object.entries(own ?? {}).flatMap(([slot, keys]) => Object.entries(keys).filter(([, c]) => c).map(([key, c]) => [Number(slot), Number(key), c.colour, c.shimmer, c.flag ?? 0]));

/** The other way round, with everything that cannot be an own colour left out. */
export function ownFromList(list) {
  const own = {};
  if (!Array.isArray(list)) return own;
  for (const row of list.slice(0, MAX_COLOURS)) {
    if (!Array.isArray(row)) continue;
    const [slot, key, colour, shimmer, flag] = row;
    (own[slot] ??= {})[key] = { colour, shimmer: shimmer ?? null, flag };
  }
  return cleanOwn(own);
}

/** The flag nfsu2.xyz keeps with a colour for the finish of the stock colour it replaces. */
export const flagOf = (name) => (name?.startsWith('METAL') ? 1 : name?.startsWith('CUSTOMPAINT') ? 2 : 0);

export const toHex = (rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
export const fromHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
