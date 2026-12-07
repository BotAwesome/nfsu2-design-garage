// Reads the parts of the custom cars of nfsu2.xyz (NEWCARS.DAT, from the owner's folder of custom content)
// and writes src/data/newcars.json in the shape of planner.json's `cars`, plus stand-in stock keys.
// Names, keys and numbers only; no model or texture data. Local use only: the mods' licence asks for the
// author's approval before anything built from them is published.
// Usage: node tools/extract_newcars.mjs <folder with NEWCARS.DAT and one folder per car>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as nfs from '../src/planner/game/nfs.js';
import { extend } from '../src/planner/keys.js';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.argv[2]) throw new Error('Usage: node tools/extract_newcars.mjs <folder with NEWCARS.DAT and the cars>');
const dir = process.argv[2].replace(/\\/g, '/').replace(/\/$/, '');
const planner = JSON.parse(readFileSync(`${root}src/data/planner.json`, 'utf8'));
const stock = JSON.parse(readFileSync(`${root}src/data/stockcars.json`, 'utf8'));

const bytes = new Uint8Array(readFileSync(`${dir}/NEWCARS.DAT`));
const dv = new DataView(bytes.buffer);
const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4)).replace(/[\0 ]+$/, '');
const OWN = [0, 1, 2, 5, 6, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 30, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 60];
const NEEDS_MODEL = new Set([1, 2, 6, 9, 11, 14, 15]);
const DECAL_COUNT = 0xa77bdcfa;
const TEXTURE_NAME = nfs.nameHash('TEXTURE_NAME');
const PART_STRIDE = 128;
// What the body style of each car shares with the stock cars (the file does not say).
const LIKE = { HS2000: 'MIATA', INTEGRA: 'RSX', IMPREZA25: 'IMPREZAWRX' };

// File: N2NC, version, 0x10, count; then one NCAR chunk per car with CAR, ROW, STR, PART, ORIG, ... inside.
const cars = {};
for (let at = 0x10; at + 8 <= bytes.length; ) {
  const size = dv.getUint32(at + 4, true);
  if (tag(at) !== 'NCAR') break;
  const sub = {};
  for (let o = at + 8; o + 8 <= at + 8 + size; o += 8 + dv.getUint32(o + 4, true)) sub[tag(o)] = { at: o + 8, size: dv.getUint32(o + 4, true) };
  const row = sub.ROW.at;
  const name = String.fromCharCode(...bytes.subarray(row, row + 32)).split('\0')[0];
  cars[name] = { sub, row };
  at += 8 + size;
}

const result = {};
const keys = {};
const vinylKeys = planner.shared.VINYL.map((v) => v);
for (const [car, { sub, row }] of Object.entries(cars)) {
  const strs = bytes.subarray(sub.STR.at, sub.STR.at + sub.STR.size);
  const text = (o) => String.fromCharCode(...strs.subarray(o, strs.indexOf(0, o)));
  const count = dv.getUint32(sub.PART.at, true);
  const first = sub.PART.at + 8;
  const collection = nfs.nameHash(car);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const at = first + i * PART_STRIDE;
    const w = (n) => dv.getUint32(at + n * 4, true);
    if (w(2) !== collection) continue;
    const attrs = new Map();
    // Attribute pairs follow the name offsets: [count] name hash value ... ; scan for the ones the planner needs.
    for (let n = 4; n < 31; n++) {
      if (w(n) === DECAL_COUNT) attrs.set('d', w(n + 1));
      if (w(n) === TEXTURE_NAME) attrs.set('tx', w(n + 1));
    }
    parts.push({ key: w(0), cls: w(1) & 0xff, level: ((w(1) >> 8) & 0xff) >> 5, name: text(w(3)).trim(), attrs });
  }

  const folder = `${dir}/${car}`;
  const models = new Set(nfs.geometry(new Uint8Array(readFileSync(`${folder}/GEOMETRY.BIN`))).entries.keys());
  const modelFile = (key) => ['_A', '_B', '_LEFT_A'].some((s) => models.has(extend(key, s)));
  const have = new Set(parts.map((p) => p.key));
  const carbonOf = new Map(parts.map((p) => [extend(p.key, '_CF'), p.key]).filter(([k]) => have.has(k)));
  const list = [];
  for (const p of parts) {
    if (!OWN.includes(p.cls)) continue;
    const base = carbonOf.get(p.key);
    const entry = { k: p.key, c: p.cls, n: p.name.replace(/ CARBON FIBRE$/, '') };
    if (p.level) entry.l = p.level;
    if (base !== undefined) entry.cf = base;
    if (p.attrs.has('d')) entry.d = p.attrs.get('d');
    if ((p.cls === 14 || p.cls === 15) && p.attrs.has('tx')) entry.tx = p.attrs.get('tx');
    if (p.cls === 6) {
      const kit = [1, 2, 3, 4, 5].find((n) => nfs.nameHash(`${car}_KITW0${n}_BODY`) === p.key);
      if (kit) entry.w = kit;
    }
    if (p.cls >= 17 && p.cls <= 22) entry.w = Number(p.name.match(/(\d)$/)?.[1] ?? 0);
    if (p.cls >= 44 && p.cls <= 47) {
      const side = { 44: 'LEFT_DOOR', 45: 'RIGHT_DOOR', 46: 'LEFT_QUARTER', 47: 'RIGHT_QUARTER' }[p.cls];
      const kit = [1, 2, 3, 4].find((n) => ['MEDIUM', 'SMALL'].some((size) => nfs.nameHash(`${car}_WIDE${n}_DECAL_${side}_RECT_${size}`) === p.key));
      if (kit) entry.w = kit;
    }
    if (NEEDS_MODEL.has(p.cls) && !modelFile(base ?? p.key) && !(p.cls === 6 && !entry.w) && p.name !== 'STOCK') continue;
    list.push(entry);
  }

  const vinyls = nfs.textures(new Uint8Array(readFileSync(`${folder}/VINYLS.BIN`))).entries;
  const noVinyl = planner.shared.VINYL.filter((v) => !v.t || v.t.startsWith('DEBUG') || !vinyls.has(nfs.nameHash(`${car}_${v.t}`))).map((v) => v.k);
  const like = planner.cars[LIKE[car]];
  const places = [0, 1, 2, 3].map((k) => [0, 4, 8].map((o) => Math.round(dv.getFloat32(row + 0x120 + k * 0x30 + o, true) * 1000) / 1000));
  result[car] = { spoiler: like.spoiler, mirrors: like.mirrors, rim: bytes[row + 0xdc], wheels: places, noVinyl, parts: list };

  // Stand-in stock keys: slot by slot the part of the same class and position as in a stock car of the same style.
  const donor = stock[LIKE[car]].keys;
  const byKey = new Map(planner.cars[LIKE[car]].parts.map((p) => [p.k, p]));
  const mine = (cls) => list.filter((p) => p.c === cls);
  const theirs = (cls) => planner.cars[LIKE[car]].parts.filter((p) => p.c === cls);
  // Hood, trunk and their undersides are not offered, but the stock car has one of each (slot = class).
  const single = (cls) => parts.find((p) => p.cls === cls)?.key;
  keys[car] = donor.map((k, slot) => {
    if ([8, 10, 25, 26].includes(slot)) return single(slot) ?? k;
    const d = byKey.get(k);
    if (!d) return k;
    const at = theirs(d.c).findIndex((p) => p.k === k);
    return (mine(d.c)[at] ?? mine(d.c)[0])?.k ?? 0;
  });
}

writeFileSync(`${root}src/data/newcars.json`, `${JSON.stringify({ source: 'NEWCARS.DAT of nfsu2.xyz', cars: result, stock: keys })}\n`);
for (const [car, c] of Object.entries(result)) {
  const per = {};
  for (const p of c.parts) per[p.c] = (per[p.c] ?? 0) + 1;
  console.log(car, 'rim', c.rim, c.spoiler, c.mirrors, JSON.stringify(per), 'noVinyl', c.noVinyl.length);
}
