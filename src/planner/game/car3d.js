// Puts a planned car together from the models in the player's own game folder.
// Car space: x forward, y left, z up.

import { extend } from '../keys.js';
import { colourOf, composeSkin, lookOf } from '../look.js';
import { DECAL_PLACES } from '../model.js';
import { platformModels } from './garage.js';
import { openGameShader } from './gameShader.js';
import * as nfs from './nfs.js';
import { boxOf, hinge, readAnimations, topAt } from './poses.js';

const MATERIALS = {
  CARSKIN: { colour: null, mirror: 0.3 },
  DULLPLASTIC: { colour: [26, 27, 29] },
  PLAINNOTHING: { colour: [10, 10, 11] },
  GRILL: { colour: [20, 20, 22] },
  RUBBER: { colour: [70, 70, 72], bare: [32, 33, 35], textured: true },
  PAINTED: { colour: null, mirror: 0.3 }, // paint of skirts and some bumpers and kits, under its own shader
  MAGSILVER: { colour: [255, 255, 255], bare: [186, 190, 197], mirror: 0.24, textured: true },
  MAGCHROME: { colour: [255, 255, 255], bare: [214, 220, 228], mirror: 0.55, textured: true },
  MAGGUNMETAL: { colour: [150, 156, 166], bare: [98, 103, 112], mirror: 0.3, textured: true },
  USER_RIMS: { colour: [255, 255, 255], bare: [190, 194, 200], mirror: 0.26, textured: true },
  ALUMINUM: { colour: [150, 153, 158], mirror: 0.3 },
  CHROME: { colour: [190, 195, 200], mirror: 0.5 },
  WINDSHIELD: { colour: [16, 22, 28], mirror: 0.35 },
  WINDOWMASK: { colour: [8, 8, 9] },
  DECAL: { colour: [255, 255, 255], textured: true, cut: true },
  HEADLIGHT: { colour: [150, 160, 170], mirror: 0.26 },
  HEADLIGHTREFLECTOR: { colour: [190, 196, 204], mirror: 0.3 },
  HEADLIGHTGLASS: { colour: [150, 165, 180], mirror: 0.4, glass: true },
  BRAKELIGHT: { colour: [120, 12, 14], mirror: 0.26 },
  BRAKELIGHTGLASS: { colour: [140, 16, 18], mirror: 0.4, glass: true },
  CLEARPLASTIC: { colour: [170, 180, 190], mirror: 0.4, glass: true },
  CARBONFIBRE: { colour: null, mirror: 0.32, carbon: true },
  BRAKEDISC: { colour: [110, 110, 112] },
  CALIPER: { colour: [60, 60, 64] },
  MIRROR: { colour: null, mirror: 0.3 }, // the painted shell of a bought mirror
  MOLDINGS: { colour: [30, 31, 33] },
  EXHAUST_TIP: { colour: [160, 164, 170], mirror: 0.35 },
  DULLENGINE: { colour: [74, 76, 80], mirror: 0.12 },
  HOSES: { colour: [52, 54, 58], mirror: 0.2 }, // painted with the engine paint
};
// Shaders without a name of their own in the trunk and engine bay: carpet and lining.
const LINING = { colour: [44, 45, 48], mirror: 0.03 };
const SHADERS = new Map([
  ...Object.keys(MATERIALS).map((n) => [nfs.nameHash(n), n]),
  // Two shaders whose names are not known: they are told apart by where they lie on the models.
  [0xa7366ae6, 'PAINTED'], [0xb57aef2e, 'CARBONFIBRE'],
]);
// Lamp models name stand-in textures; the chosen lamp style brings the pictures for them.
const LAMP_PICTURES = new Map(['HEADLIGHT', 'BRAKELIGHT'].flatMap((lamp) => ['LEFT', 'RIGHT'].flatMap((side) => [
  [nfs.nameHash(`${lamp}_${side}`), '_OFF'], [nfs.nameHash(`${lamp}_GLASS_${side}`), '_GLASS_OFF'],
])));
// The stand-in between two tail lamps shows the strip of the dealer's lamps.
const MIDDLE_PICTURE = 0x7521dd8e;
// Decal layout models name a numbered stand-in picture per position.
// Decals that move with an opening part.
const DECAL_HINGES = { hood: 'hood', doorLeft: 'doorLeft', doorRight: 'doorRight' };
const DECAL_QUADS = new Map(Array.from({ length: 8 }, (_, i) => [nfs.nameHash(`DUMMY_DECAL${i + 1}`), i]));
const ON_WINDOW = new Set(['windshield', 'rearWindow']);
const METALS = new Set(['ALUMINUM', 'CHROME', 'MAGSILVER', 'MAGCHROME', 'MAGGUNMETAL', 'USER_RIMS']);
const MARKER = {
  spoiler: nfs.nameHash('SPOILER'), roofScoop: nfs.nameHash('ROOF_SCOOP'), mirrorLeft: 0x9b971511, mirrorRight: 0x0ee87ec4,
  exhaustLeft: nfs.nameHash('LEFT_EXHAUST'), exhaustRight: nfs.nameHash('RIGHT_EXHAUST'),
};

// Where the twelve audio components of a trunk layout sit (slots 35 to 46).
const AUDIO_MARKERS = Array.from({ length: 12 }, (_, i) => nfs.nameHash(`MARKER_AUDIO_COMP_${i}`));
// Neon tubes run from a START to an END marker: under the car on the bumpers, skirts and widebody kits,
// in the cabin on the body, in the engine bay on the engine, in the trunk on its audio layout.
const NEON_TUBES = {
  under: ['FRONT', 'SIDE', 'REAR'].flatMap((side) => Array.from({ length: 3 }, (_, i) => [nfs.nameHash(`${side}_NEON_${i}_START`), nfs.nameHash(`${side}_NEON_${i}_END`)])),
  cabin: Array.from({ length: 6 }, (_, i) => [nfs.nameHash(`CABIN_NEON_START_${i}`), nfs.nameHash(`CABIN_NEON_END_${i}`)]),
  engine: Array.from({ length: 8 }, (_, i) => [nfs.nameHash(`ENGINE_NEON_START_${i}`), nfs.nameHash(`ENGINE_NEON_END_${i}`)]),
  trunk: Array.from({ length: 4 }, (_, i) => [nfs.nameHash(`MARKER_TRUNK_NEON_START_${i}`), nfs.nameHash(`MARKER_TRUNK_NEON_END_${i}`)]),
};
// Which of the six cabin tubes each cabin frame lights. The game's own choice is not known; this
// spreads them from the middle out.
const CABIN_FRAMES = [[0, 3], [1, 2], [1, 2, 4, 5], [0, 1, 2, 3, 4, 5]];
// Subwoofers name no model of their own: the brands come in the order of the speaker models.
const SUB_BRANDS = ['KICKER', 'MTX', 'JL AUDIO', 'CLARION', 'NFSU'];

/** A glowing tube from `a` to `b` as triangles: six sides, `r` thick. */
function tube(a, b, r = 0.011) {
  const d = [0, 1, 2].map((i) => b[i] - a[i]);
  const length = Math.hypot(...d) || 1;
  const u = d.map((v) => v / length);
  const helper = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const side = cross(u, helper).map((v, _, all) => v / Math.hypot(...all));
  const up = cross(side, u);
  const ring = Array.from({ length: 6 }, (_, k) => {
    const t = (k / 6) * Math.PI * 2;
    return [0, 1, 2].map((i) => side[i] * Math.cos(t) + up[i] * Math.sin(t));
  });
  const position = [], normal = [], uv = [];
  for (let k = 0; k < 6; k++) {
    const n0 = ring[k], n1 = ring[(k + 1) % 6];
    const p = (end, n) => [0, 1, 2].map((i) => end[i] + n[i] * r);
    for (const [end, n] of [[a, n0], [b, n0], [b, n1], [a, n0], [b, n1], [a, n1]]) {
      position.push(...p(end, n));
      normal.push(...n);
      uv.push(0, 0);
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv) };
}

/** Moves a point of a part onto a mount point. */
const onMarker = (m) => (p, n) => [
  [0, 1, 2].map((i) => p[0] * m[i] + p[1] * m[4 + i] + p[2] * m[8 + i] + m[12 + i]),
  [0, 1, 2].map((i) => n[0] * m[i] + n[1] * m[4 + i] + n[2] * m[8 + i]),
];
const shiftTo = (m) => (p, n) => [[p[0] + m[12], p[1] + m[13], p[2] + m[14]], n];

const middleY = (model) => {
  let low = Infinity, high = -Infinity;
  for (let v = 1; v < model.vertices.length; v += 9) { low = Math.min(low, model.vertices[v]); high = Math.max(high, model.vertices[v]); }
  return (low + high) / 2;
};

export async function openCar3d(source, data, carId) {
  const car = data.cars[carId];
  const packs = new Map();
  const loadPack = (path, kind) => {
    if (!packs.has(path)) {
      packs.set(path, source.read(path).then((bytes) => kind(bytes)).catch(() => null));
    }
    return packs.get(path);
  };
  const geometry = (folder, file = 'GEOMETRY.BIN') => loadPack(`CARS/${folder}/${file}`, nfs.geometry);
  const own = await geometry(carId);
  if (!own) throw new Error(`CARS/${carId}/GEOMETRY.BIN`);
  const texturePacks = (await Promise.all([`CARS/${carId}/TEXTURES.BIN`, 'CARS/TEXTURES.BIN', 'CARS/WHEELS/TEXTURES.BIN', 'CARS/AUDIO/TEXTURES.BIN']
    .map((path) => loadPack(path, nfs.textures)))).filter(Boolean);

  const models = new WeakMap();
  function model(pack, key) {
    if (!pack || !pack.entries.has(key)) return null;
    if (!models.has(pack)) models.set(pack, new Map());
    const cache = models.get(pack);
    if (!cache.has(key)) {
      let found = null;
      try { found = nfs.part(pack.block(key)); } catch { /* A model this reader cannot take is left out. */ }
      cache.set(key, found);
    }
    return cache.get(key);
  }

  const pictures = new Map();
  function picture(key) {
    if (!pictures.has(key)) {
      const pack = texturePacks.find((p) => p.entries.has(key));
      let found = null;
      try { found = pack ? nfs.image(pack.block(key)) : null; } catch { /* Unknown format: drawn plain. */ }
      pictures.set(key, found);
    }
    return pictures.get(key);
  }

  const base = model(own, nfs.nameHash(`${carId}_BASE_A`));
  const mounts = nfs.markers(own.block(nfs.nameHash(`${carId}_BASE_A`)) ?? new Uint8Array(0));

  /** Triangle groups of one model: {position, normal, uv, colour, mirror, texture, role, carbon, cut, tag}. */
  function add(groups, found, { tag, paint = 'skin', carbon = false, move, lamps, wheel, tips, pictured, lining, spin, hinged = null }) {
    if (!found) return;
    for (const g of found.groups) {
      const kind = SHADERS.get(g.shader);
      if (wheel && kind === 'PLAINNOTHING') continue;
      let material = MATERIALS[kind] ?? (lining ? LINING : { colour: [22, 23, 25] });
      // Audio components wear the brands' picture over their own material.
      let texture = material.textured || pictured ? picture(g.texture) : null;
      if (pictured && texture && !material.textured) material = { ...material, colour: [228, 228, 230] };
      let role = null;
      if (kind === 'CARSKIN' || kind === 'PAINTED' || kind === 'MIRROR' || material.carbon) role = paint;
      else if (kind === 'HOSES') role = 'engine';
      else if (kind === 'EXHAUST_TIP') role = 'exhaust';
      else if (kind === 'CALIPER') role = 'caliper';
      else if (kind === 'WINDSHIELD') role = 'glass';
      else if (wheel && METALS.has(kind)) role = 'rim';
      else if (tips && METALS.has(kind)) role = 'exhaust';
      const suffix = LAMP_PICTURES.get(g.texture);
      const middle = g.texture === MIDDLE_PICTURE;
      if (lamps && (suffix || middle) && kind !== 'CARSKIN' && kind !== 'DULLPLASTIC') {
        texture = middle ? picture(extend(lamps.stock, '_OFF')) : picture(extend(lamps.key, suffix));
        // A style without a cover picture has no cover.
        if (!texture && material.glass) continue;
        if (texture) material = { colour: [255, 255, 255], mirror: material.mirror ?? 0.2, glass: material.glass };
        role = lamps.role;
      }
      // The woven lining inside a headlight is its reflector, not a carbon panel of the body.
      const lamp = lamps?.role === 'lamp' && material.carbon;
      if (lamp) role = 'reflector';
      const shape = shapeOf(found, g, move);
      if (!shape) continue;
      groups.push({ ...shape, colour: (!texture && material.bare) || material.colour || [128, 130, 134], mirror: material.mirror ?? 0.04, texture, role, carbon: !lamp && (carbon || !!material.carbon), cut: !!material.cut, glass: !!material.glass, tag, kind, hinged, ...(spin && { spin }) });
    }
  }

  /** The triangles of one group of a model, moved if asked. */
  function shapeOf(found, g, move) {
    const count = g.count - (g.count % 3);
    if (!count) return null;
    const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    for (let k = 0; k < count; k++) {
      const v = found.indices[g.start + k] * 9;
      let p = [found.vertices[v], found.vertices[v + 1], found.vertices[v + 2]];
      let n = [found.vertices[v + 3], found.vertices[v + 4], found.vertices[v + 5]];
      if (move) [p, n] = move(p, n);
      position.set(p, k * 3);
      normal.set(n, k * 3);
      uv.set([found.vertices[v + 7], found.vertices[v + 8]], k * 2);
    }
    return { position, normal, uv };
  }

  /** The key a model is stored under and whether it is the carbon version of that model. */
  function chosen(planner, keys, id) {
    const option = planner.current(planner.item(id), keys);
    const key = keys[planner.item(id).slots[0]];
    if (!option) return { option: null, key, model: key, carbon: false };
    if (option.carbon === key) return { option, key, model: option.entry.k, carbon: true };
    const entry = option.sizes?.find((s) => s.key === key)?.entry ?? option.entry;
    return { option, key, entry, model: entry?.cf ?? key, carbon: entry?.cf !== undefined };
  }

  const carbonChosen = (planner, keys, id) => {
    const name = planner.current(planner.item(id), keys)?.name;
    return !!name && name !== 'CARBON FIBRE NONE';
  };

  const ownKey = (name) => nfs.nameHash(`${carId}_${name}_A`);
  /** Adds a part of the car under its key, whole or in two halves. */
  function addOwn(groups, key, options, suffixes = ['_A', '_B']) {
    const suffix = suffixes.find((s) => own.entries.has(extend(key, s)));
    if (suffix) return add(groups, model(own, extend(key, suffix)), options);
    for (const side of ['_LEFT_A', '_RIGHT_A']) add(groups, model(own, extend(key, side)), options);
  }
  /** The model of a part of the car and its markers, or nulls. */
  function ownModel(key, suffixes = ['_A', '_UNLIT_A', '_B']) {
    const suffix = suffixes.find((s) => own.entries.has(extend(key, s)));
    if (!suffix) return { found: null, marks: new Map() };
    return { found: model(own, extend(key, suffix)), marks: nfs.markers(own.block(extend(key, suffix))) };
  }

  // How the parts open; a car without the file opens them by plain hinges.
  let animations = new Map();
  const turnOf = (name, fallback) => animations.get(name) ?? fallback;

  /** Opens the hinged groups: {hood, trunk, doors} say which; `style` is the door style's name. */
  function openUp(groups, pose, parts, kit, style) {
    const moves = {};
    if (pose.trunk) {
      const { found } = ownModel(parts.trunk, ['_A', '_B']);
      if (found) {
        const { low, high } = boxOf(found);
        const { axis, angle } = turnOf('TRUNK_REG', { axis: [0, 1, 0], angle: 1.2 });
        moves.trunk = hinge(axis, angle, [high[0], 0, topAt(found, high[0]) ?? high[2]]);
        // A rear window that lies in the lid (hatchbacks, SUVs) opens with it, and so do the decals on it;
        // on a sedan the window sits on the body and stays.
        const reach = 0.05;
        for (const g of groups) {
          if (g.tag !== 'decals' || g.place !== 'rearWindow') continue;
          const at = [0, 0, 0];
          for (let i = 0; i < g.position.length; i += 3) for (let a = 0; a < 3; a++) at[a] += g.position[i + a] / (g.position.length / 3);
          if (at.every((v, a) => v >= low[a] - reach && v <= high[a] + reach)) g.hinged = 'trunk';
        }
      }
    }
    if (pose.hood) {
      const { found } = ownModel(parts.hood, ['_A', '_B']);
      if (found) {
        const { low, high } = boxOf(found);
        const { axis, angle } = turnOf('HOOD_REG', { axis: [0, -1, 0], angle: 0.8 });
        moves.hood = hinge(axis, angle, [low[0], 0, topAt(found, low[0]) ?? high[2]]);
      }
    }
    if (pose.doors) {
      for (const [side, door, sign] of [['LEFT', parts.doors[0], 1], ['RIGHT', parts.doors[1], -1]]) {
        const { found } = ownModel(door, ['_A', '_B']);
        if (!found) continue;
        const { low, high } = boxOf(found);
        const name = style === 'SCISSOR' || style === 'SUICIDE' ? `${side}_DOOR_${style}` : kit ? `${side}_DOOR_WIDE${kit}` : `${side}_DOOR_REG`;
        const { axis, angle } = turnOf(name, turnOf(`${side}_DOOR_REG`, { axis: [0, 0, -sign], angle: 0.65 }));
        // Upward doors turn about the lower front, the others about their front or back edge.
        const upward = Math.abs(axis[1]) > 0.7;
        const x = style === 'SUICIDE' && !upward ? low[0] : high[0];
        const y = sign > 0 ? high[1] : low[1];
        moves[side === 'LEFT' ? 'doorLeft' : 'doorRight'] = hinge(axis, angle, [x, y, upward ? low[2] + 0.3 * (high[2] - low[2]) : 0]);
      }
    }
    for (const g of groups) {
      const move = moves[g.hinged];
      if (!move) continue;
      const { position, normal } = g;
      for (let i = 0; i < position.length; i += 3) {
        const [p, n] = move([position[i], position[i + 1], position[i + 2]], [normal[i], normal[i + 1], normal[i + 2]]);
        position.set(p, i);
        normal.set(n, i);
      }
    }
  }

  /** The audio components of a trunk layout on their markers. */
  async function addAudio(groups, keys, marks) {
    const pack = await geometry('AUDIO');
    if (!pack) return;
    const list = data.shared.AUDIO;
    for (let i = 0; i < AUDIO_MARKERS.length; i++) {
      const mount = marks.get(AUDIO_MARKERS[i]);
      const entry = mount && list.find((e) => e.k === keys[35 + i]);
      if (!entry) continue;
      const sub = entry.n.match(/^(.*) SUB - (\d+) INCH$/);
      const brand = sub ? SUB_BRANDS.indexOf(sub[1]) : -1;
      const named = (suffix) => (brand >= 0 ? nfs.nameHash(`AUDIO_COMP_SPEAKER${brand}_${sub[2]}${suffix}`) : extend(entry.k, suffix));
      for (const suffix of ['_A', '_PAINT_A']) {
        add(groups, model(pack, named(suffix)), { tag: 'audio', paint: 'audio', pictured: true, move: onMarker(mount) });
      }
    }
  }

  /** Neon tubes between the START and END markers of `marks`; `zone` is the neon item they shine in. */
  function addNeon(groups, marks, pairs, zone, hinged = null) {
    for (const [start, end] of pairs) {
      const a = marks.get(start), b = marks.get(end);
      if (!a || !b) continue;
      groups.push({ ...tube(a.slice(12, 15), b.slice(12, 15)), colour: [255, 255, 255], mirror: 0, texture: null, role: 'neon', zone, carbon: false, cut: false, glass: false, tag: 'neon', hinged });
    }
  }

  /**
   * The triangle groups of a planned car. With `only`, just the parts of that item (for its picture:
   * one wheel, one mirror). `pose` opens {doors, hood, trunk}.
   */
  async function scene(planner, keys, only, pose = {}) {
    const groups = [];
    const lit = (id) => (only ? null : planner.current(planner.item(id), keys)?.rgb);
    const glows = (id) => { const rgb = lit(id); return !!rgb && rgb !== '000000'; };
    const want = (tag) => !only || only === tag || only === 'widebody' || only === 'vinyl';
    const kit = planner.kitOf(keys);
    const kitCarbon = carbonChosen(planner, keys, 'carbonBody');
    const doorCarbon = carbonChosen(planner, keys, 'carbonDoors');

    if (!only || only === 'widebody' || only === 'vinyl') {
      add(groups, base, {});
      for (const name of ['KIT00_ROOF', 'KIT00_ATTACHMENT1', 'KIT00_ATTACHMENT2']) add(groups, model(own, ownKey(name)), {});
      addOwn(groups, keys[10], { carbon: carbonChosen(planner, keys, 'carbonTrunk'), hinged: 'trunk' });
      if (kit) addOwn(groups, keys[6], { tag: 'widebody', carbon: kitCarbon });
      else {
        for (const name of ['KIT00_FENDER', 'KIT00_QUARTER']) add(groups, model(own, ownKey(name)), {});
        addOwn(groups, keys[5], {});
      }
      addOwn(groups, keys[17], { carbon: doorCarbon, hinged: 'doorLeft' });
      addOwn(groups, keys[18], { carbon: doorCarbon, hinged: 'doorRight' });
      // What only shows with a part open: the inside of the doors and their sills, the trunk floor.
      if (pose.doors) {
        addOwn(groups, keys[19], { hinged: 'doorLeft', lining: true });
        addOwn(groups, keys[20], { hinged: 'doorRight', lining: true });
        addOwn(groups, keys[21], { lining: true });
        addOwn(groups, keys[22], { lining: true });
      }
      if (pose.trunk) {
        // This is the trunk lid's own inner liner, not the car's floor: without the hinge it stays
        // shut across the opening, sealing off whatever the lid reveals.
        addOwn(groups, keys[26], { lining: true, hinged: 'trunk' });
        const layout = ownModel(keys[34]);
        add(groups, layout.found, { tag: 'audio', paint: 'audio', lining: true });
        await addAudio(groups, keys, layout.marks);
        if (glows('neonTrunk')) addNeon(groups, layout.marks, NEON_TUBES.trunk, 'neonTrunk');
      }
    }

    if (!kit) {
      for (const [id, slot] of [['frontBumper', 1], ['rearBumper', 2], ['skirt', 11]]) {
        if (want(id)) addOwn(groups, keys[slot], { tag: id, carbon: kitCarbon });
      }
    }
    const hood = chosen(planner, keys, 'hood');
    if (want('hood')) addOwn(groups, hood.model, { tag: 'hood', carbon: hood.carbon || carbonChosen(planner, keys, 'carbonHood'), hinged: 'hood' });
    for (const [id, cls] of [['headlights', 14], ['taillights', 15]]) {
      if (!want(id)) continue;
      const lamp = chosen(planner, keys, id);
      const stock = car.parts.find((p) => p.c === cls && p.n === 'STOCK')?.tx;
      const lamps = lamp.entry?.tx ? { key: lamp.entry.tx, stock: stock ?? lamp.entry.tx, role: id === 'headlights' ? 'lamp' : null } : null;
      addOwn(groups, lamp.model, { tag: id, lamps });
    }
    if (only === 'engine' || (!only && pose.hood)) {
      const engine = chosen(planner, keys, 'engine').model;
      addOwn(groups, engine, { tag: 'engine', lining: true });
      if (!only) {
        addOwn(groups, keys[25], { tag: 'engine', lining: true });
        if (glows('neonEngine')) addNeon(groups, ownModel(engine).marks, NEON_TUBES.engine, 'neonEngine');
      }
    }
    if (!only) {
      // Under the car: the tubes of the bumpers and skirts, or of the widebody kit.
      if (glows('neon')) for (const slot of kit ? [6] : [1, 11, 2]) addNeon(groups, ownModel(keys[slot]).marks, NEON_TUBES.under, 'neon');
      if (glows('neonCabin')) {
        const frame = Math.max(0, planner.options(planner.item('neonFrame'), keys).indexOf(planner.current(planner.item('neonFrame'), keys)));
        addNeon(groups, mounts, (CABIN_FRAMES[frame] ?? CABIN_FRAMES[0]).map((i) => NEON_TUBES.cabin[i]), 'neonCabin');
      }
    }

    if (want('spoiler')) {
      const spoiler = chosen(planner, keys, 'spoiler');
      if (own.entries.has(extend(spoiler.model, '_A'))) {
        // This model's own vertices sit in mount-local space, same as a shared spoiler: it still needs the marker mount.
        const mount = mounts.get(MARKER.spoiler);
        addOwn(groups, spoiler.model, { tag: 'spoiler', carbon: spoiler.carbon, move: mount ? onMarker(mount) : undefined, hinged: mount ? 'trunk' : null });
      } else {
        // nfsu2.xyz's Underground 1 hatch spoilers sit in their own pack beside the game's (GEOMETRY_UG1.BIN): drawn
        // where the chosen folder holds it, left out otherwise.
        const key = extend(spoiler.model, '_A');
        let pack = await geometry(car.spoiler);
        if (!pack?.entries.has(key)) pack = await geometry(car.spoiler, 'GEOMETRY_UG1.BIN');
        const mount = mounts.get(MARKER.spoiler);
        // Whichever pack it comes from, a mounted spoiler rides the trunk/hatch lid, so it opens with it.
        if (mount) add(groups, model(pack, key), { tag: 'spoiler', paint: 'spoiler', carbon: spoiler.carbon, move: onMarker(mount), hinged: 'trunk' });
      }
    }
    if (want('roofScoop')) {
      const scoop = chosen(planner, keys, 'roofScoop');
      const mount = mounts.get(MARKER.roofScoop);
      const pack = await geometry('ROOF');
      if (mount) add(groups, model(pack, extend(scoop.model, '_A')), { tag: 'roofScoop', paint: 'roof', carbon: scoop.carbon, move: onMarker(mount) });
    }
    if (want('mirrors')) {
      const mirrors = chosen(planner, keys, 'mirrors');
      const style = mirrors.option?.entry?.m;
      if (!style) {
        for (const side of only === 'mirrors' ? ['LEFT'] : ['LEFT', 'RIGHT']) add(groups, model(own, ownKey(`KIT00_${side}_SIDE_MIRROR`)), { tag: 'mirrors' });
      } else {
        const pack = await geometry(car.mirrors);
        const type = car.mirrors.replace('MIRRORS_', '');
        const carbon = style.endsWith('_CF') || mirrors.option.carbon === mirrors.key;
        for (const side of only === 'mirrors' ? ['LEFT'] : ['LEFT', 'RIGHT']) {
          const found = model(pack, nfs.nameHash(`MIRROR_${type}_${side}_STYLE${style.slice(0, 2)}_A`));
          const mount = mounts.get(side === 'LEFT' ? MARKER.mirrorLeft : MARKER.mirrorRight);
          // A model made for the right side needs no mirroring by its mount point.
          if (found && mount) add(groups, found, { tag: 'mirrors', paint: 'mirror', carbon, move: side === 'RIGHT' && middleY(found) < 0 ? shiftTo(mount) : onMarker(mount) });
        }
      }
    }
    if (want('exhaust')) {
      const exhaust = chosen(planner, keys, 'exhaust');
      const isOwn = own.entries.has(extend(exhaust.model, '_A'));
      const found = model(isOwn ? own : await geometry('EXHAUST'), extend(exhaust.model, '_A'));
      const rear = kit ? keys[6] : keys[2];
      const block = own.block(extend(rear, '_A'));
      const places = block ? nfs.markers(block) : new Map();
      const at = [MARKER.exhaustLeft, MARKER.exhaustRight].map((k) => places.get(k)).filter(Boolean);
      if (only === 'exhaust') add(groups, found, { tag: 'exhaust', tips: true });
      else for (const mount of at) add(groups, found, { tag: 'exhaust', tips: true, move: shiftTo(mount) });
    }
    if (want('rims') || want('brakes')) {
      const places = only === 'rims' || only === 'brakes' ? [car.wheels[0]] : car.wheels;
      const rim = chosen(planner, keys, 'rims');
      const brake = chosen(planner, keys, 'brakes');
      const rimPack = rim.entry?.f ? await geometry('WHEELS', `GEOMETRY_${rim.entry.f}.BIN`) : own;
      const brakePack = own.entries.has(extend(brake.model, '_A')) ? own : await geometry('BRAKES');
      // A rim from a mod has no model here: the dealer's wheel stands in, so the car never loses its wheels.
      const wheelModel = model(rimPack, extend(rim.model, '_A')) ?? model(own, extend(planner.stock[29], '_A'));
      const brakeModel = model(brakePack, extend(brake.model, '_A'));
      for (const [x, y, z] of places) {
        const side = y > 0 ? 1 : -1;
        const turn = (found, inward) => {
          if (!found) return null;
          const middle = middleY(found);
          return (p, n) => [[p[0] * -side + x, (p[1] - middle) * -side + y - side * inward, p[2] + z], [n[0] * -side, n[1] * -side, n[2]]];
        };
        if (want('rims') && only !== 'brakes') {
          add(groups, wheelModel, { tag: 'rims', wheel: true, move: turn(wheelModel, 0.01) });
          // A spinner's face is a model of its own that keeps turning.
          add(groups, model(rimPack, extend(rim.model, '_SPIN_A')), { tag: 'rims', wheel: true, move: turn(wheelModel, 0.01), spin: [x, y, z] });
        }
        if (want('brakes') && only !== 'rims') add(groups, brakeModel, { tag: 'brakes', move: turn(brakeModel, 0.07) });
      }
    }
    if (!only) {
      addDecals(groups, planner, keys);
      const style = planner.current(planner.item('doorStyle'), keys)?.name;
      openUp(groups, pose, { trunk: keys[10], hood: hood.model, doors: [keys[17], keys[18]] }, kit, style);
    }
    return groups;
  }

  /** The picture of a decal; the windows take the long shape. */
  const decalPicture = (option, onWindow) => {
    const name = option?.entry?.h;
    return name ? picture(extend(name, onWindow ? '_WIDE' : '_RECT')) ?? picture(extend(name, '_WIDE')) : null;
  };

  /** Each chosen decal on the stand-in quad its layout model has for that position. */
  function addDecals(groups, planner, keys) {
    for (const place of DECAL_PLACES) {
      const { layout, positions } = planner.decalPlace(place, keys);
      const key = keys[layout.slots[0]];
      const found = ['_A', '', '_B'].map((suffix) => model(own, suffix ? extend(key, suffix) : key)).find(Boolean);
      for (const g of found?.groups ?? []) {
        const position = positions[DECAL_QUADS.get(g.texture)];
        const texture = position && decalPicture(planner.current(position, keys), ON_WINDOW.has(place.id));
        if (!texture) continue;
        // A hair above the paint, or the two surfaces flicker through each other.
        const lift = (p, n) => [p.map((v, i) => v + n[i] * 0.004), n];
        const shape = shapeOf(found, g, lift);
        if (shape) groups.push({ ...shape, colour: [255, 255, 255], mirror: 0.06, texture, role: null, carbon: false, cut: true, glass: false, tag: 'decals', place: place.id, spot: DECAL_QUADS.get(g.texture), hinged: DECAL_HINGES[place.id] ?? null });
      }
    }
  }

  /** The paint with its vinyls as one picture, or null while there is no vinyl. */
  async function skin(planner, keys, custom = null) {
    const layers = [];
    for (const item of planner.categories.find((c) => c.id === 'vinyls').items) {
      const option = planner.current(item, keys);
      if (!option?.texture) continue;
      // Underground 1 vinyls sit in nfsu2.xyz's own vinyl pack of the car (VINYLPACKS, see files.js).
      const pack = option.texture.startsWith('UG1_')
        ? await loadPack(`VINYLPACKS/CARS/${carId}/VINYLS.BIN`, nfs.vinylPack)
        : await loadPack(`CARS/${carId}/VINYLS.BIN`, nfs.textures);
      const read = (name) => {
        const block = pack?.block(nfs.nameHash(name));
        return block ? nfs.image(block) : null;
      };
      const image = read(`${carId}_${option.texture}`);
      if (!image) continue;
      layers.push({ picture: image, mask: read(`${carId}_${option.texture}_MASK`), colours: item.colours.map((c) => colourOf(planner, keys, c.id) ?? [255, 255, 255]), gloss: game?.glossOf.get(keys[item.colours[0].slots[0]]) });
    }
    return layers.length ? composeSkin(512, lookOf(planner, keys, custom).body.colour, layers, game?.glossOf.get(keys[planner.item('paint').slots[0]]) ?? 255) : null;
  }

  // Where the folder holds the program too, its car shader draws the car.
  const game = await openGameShader(source).catch(() => null);

  animations = await source.read(`CARS/${carId}/PARTS_ANIMATIONS.bin`).then(readAnimations).catch(() => new Map());

  // And the garage it stands in.
  const room = await source.read('FRONTEND/PLATFORMS/Crib01.BIN').then(platformModels).catch(() => null);

  return { carId, scene, skin, decalPicture, game, room };
}
