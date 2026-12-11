// The Underground 1 vinyls and spoilers of nfsu2.xyz (data/ug1.json): offered for Revived only, on the cars they fit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import en from '../src/i18n/en.js';
import { readDesign, writeDesign } from '../src/planner/design.js';
import { openPlanner } from '../src/planner/model.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const ug1 = read('ug1');
const data = { ...read('planner'), ug1 };
const stock = read('stockcars');
const ORIGINAL = { revived: false };

const vinylKeys = (planner) => new Set(planner.options(planner.item('vinyl0')).map((o) => o.key));
const spoilerKeys = (planner) => new Set(planner.options(planner.item('spoiler')).map((o) => o.key));

test('the file was read whole: 254 vinyls, 43 spoilers on six hatchbacks, no key twice', () => {
  assert.equal(ug1.vinyls.length, 254);
  assert.deepEqual(Object.keys(ug1.spoilers).sort(), ['A3', 'CORSA', 'FOCUS', 'GOLF', 'PEUGOT', 'PEUGOT106']);
  assert.equal(Object.values(ug1.spoilers).flat().length, 43);
  // As the game's 11 Underground groups: the UG1_HOOD parts are the Hood group, though their textures say TEAR.
  const groups = new Set(ug1.vinyls.map((v) => v.g));
  assert.equal(groups.size, 11);
  assert.equal(ug1.vinyls.filter((v) => v.g === 'hoodArt').length, 40); // TEAR 1-10, STRIPE 1-8, MODERN 1-8, FLAME 1-7, TRIBAL 1-7
  const keys = [...ug1.vinyls, ...Object.values(ug1.spoilers).flat()].map((e) => e.k);
  assert.equal(new Set(keys).size, keys.length);
  const game = new Set(read('planner').shared.VINYL.map((v) => v.k));
  assert.ok(ug1.vinyls.every((v) => !game.has(v.k)), 'no UG1 vinyl takes the key of one of the game\'s');
});

test('Revived offers the UG1 vinyls on the cars they are made for; the PC game does not', () => {
  const samantha = ug1.vinyls.find((v) => v.n === 'SAMANTHA');
  const tear = ug1.vinyls.find((v) => v.n === 'TEAR 3');
  assert.deepEqual(samantha.cars, ['CIVIC']);
  const civic = openPlanner(data, stock, 'CIVIC');
  assert.ok(vinylKeys(civic).has(samantha.k));
  assert.ok(vinylKeys(civic).has(tear.k));
  assert.ok(!vinylKeys(openPlanner(data, stock, '240SX')).has(samantha.k));
  assert.ok(vinylKeys(openPlanner(data, stock, '240SX')).has(tear.k));
  assert.ok(!vinylKeys(openPlanner(data, stock, 'CIVIC', ORIGINAL)).has(tear.k));
  // Only the eighteen cars of Underground 1 get them: the A3 (and the other later cars) none.
  assert.equal(ug1.vinylCars.length, 18);
  assert.ok(ug1.vinylCars.includes('HS2000') && !ug1.vinylCars.includes('A3'));
  assert.ok(!vinylKeys(openPlanner(data, stock, 'A3')).has(tear.k));
  // Every UG1 vinyl lands in a group the planner has a name for.
  for (const option of civic.options(civic.item('vinyl0')).filter((o) => o.group)) assert.ok(`planner.vinyl.${option.group}` in en, option.group);
});

test('Revived offers the UG1 hatch spoilers on their six cars only', () => {
  const golf = ug1.spoilers.GOLF.find((s) => s.n === 'TRIVO');
  assert.ok(spoilerKeys(openPlanner(data, stock, 'GOLF')).has(golf.k));
  assert.ok(!spoilerKeys(openPlanner(data, stock, 'GOLF', ORIGINAL)).has(golf.k));
  assert.ok(!spoilerKeys(openPlanner(data, stock, 'A3')).has(golf.k), 'each car has keys of its own');
  assert.ok(!spoilerKeys(openPlanner(data, stock, 'RSX')).has(golf.k));
  assert.equal(ug1.spoilers.PEUGOT106.length, 7);
});

test('a design with a UG1 part loads for Revived and loses that part for the PC game', () => {
  const planner = openPlanner(data, stock, 'GOLF');
  const vinyl = ug1.vinyls.find((v) => v.n === 'FLAME 1');
  const spoiler = ug1.spoilers.GOLF[0];
  let keys = planner.choose(planner.item('vinyl0'), planner.stock, vinyl.k);
  keys = planner.choose(planner.item('spoiler'), keys, spoiler.k);
  const text = writeDesign(planner, keys, 'ug1');
  const revived = readDesign(text, data, stock);
  assert.equal(revived.missing, 0);
  assert.equal(revived.keys[64], vinyl.k);
  const original = readDesign(text, data, stock, ORIGINAL);
  assert.equal(original.missing, 2);
  assert.notEqual(original.keys[64], vinyl.k);
});

test('UG1 parts go into MODPARTS.DAT as kind 0 entries tied to the car record, as nfsu2.xyz writes them', async () => {
  const { modParts, writeModParts } = await import('../src/save/web.js');
  const empty = new Uint8Array(16);
  new DataView(empty.buffer).setUint32(0, 0x504d324e, true);
  new DataView(empty.buffer).setUint32(4, 1, true);
  const record = new Uint8Array(800).map((_, i) => i % 251);
  const handle = 0x319a8ca4;
  const golf = 0x00163087;
  // As the real backup of 2026-12-11: TRIVO on slot 12 over the stand-in SWITCHBLADE, WILD 9 on slot 64 over no vinyl.
  const parts = [[12, 0x13f76ad0, 0xb14ecada], [64, 0x4c1e3c47, 0]];
  const bytes = writeModParts(empty, handle, golf, record, parts);
  assert.equal(bytes.length, 16 + 2 * 32);
  assert.equal(new DataView(bytes.buffer).getUint32(8, true), 2);
  assert.deepEqual(Buffer.from(bytes.subarray(16, 36)).toString('hex'), 'a48c9a31873016000c000000d06af713daca4eb1');
  assert.deepEqual(modParts(bytes, golf, handle, record), parts);
  const changed = record.slice();
  changed[100] ^= 1;
  assert.deepEqual(modParts(bytes, golf, handle, changed), [], 'entries of another state of the car do not count');
  assert.deepEqual(modParts(writeModParts(bytes, handle, golf, record, []), golf, handle, record), []);
});

test('a UG1 vinyl on a custom car is a kind 0 entry for its base car, as nfsu2.xyz writes it', async () => {
  const { modParts, writeModParts } = await import('../src/save/web.js');
  const empty = new Uint8Array(16);
  new DataView(empty.buffer).setUint32(0, 0x504d324e, true);
  new DataView(empty.buffer).setUint32(4, 1, true);
  const record = new Uint8Array(800).map((_, i) => (i * 7) % 251);
  // The Impreza 2.5 RS of the backup of 2026-12-11 in career slot 5: SAMANTHA CUSTOM 8 under the hash of IMPREZAWRX.
  const [handle, base] = [0x319a8ca5, 0xcf4458f8];
  const vinyl = ug1.vinyls.find((v) => v.n === 'SAMANTHA CUSTOM 8');
  assert.equal(vinyl.k, 0x1a62aced);
  const bytes = writeModParts(empty, handle, base, record, [[64, vinyl.k, 0]]);
  assert.equal(Buffer.from(bytes.subarray(16, 36)).toString('hex'), 'a58c9a31f85844cf40000000edac621a00000000');
  assert.deepEqual(modParts(bytes, base, handle, record), [[64, vinyl.k, 0]]);
});
