import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { snapshot } from '../src/analyze.js';
import { buildBase, installedParts, levelsOf, togglePart, withPackage } from '../src/physics/build.js';
import { changesFor, openCar, switchCarMode } from '../src/save/garage.js';
import { checkProfile, GROUPS } from '../src/save/profile.js';
import { changeCar, exportSave, openSave } from '../src/save/savefile.js';
import { bytesFromTune, tuneFromBytes } from '../src/save/tune.js';
import { defaultConfig, sanitizeConfig } from '../src/state.js';
import { makeProfile, makeZip } from './synthetic.js';

const game = JSON.parse(readFileSync(new URL('../src/data/game.json', import.meta.url), 'utf8'));
const ids = game.original.cars.map((c) => c.id);
const DATA = 0x24;

const upgraded = [...installedParts(game.installed, new Array(10).fill(3))].sort((a, b) => a - b);
const profile = () => makeProfile([
  { group: 'myCars', slot: 0, carId: 'SKYLINE', parts: upgraded, levels: buildBase(game.installed.cars[0], game.installed, [], upgraded).typeLevels },
  { group: 'career', slot: 1, carId: 'COROLLA' },
]);
const changedAt = (a, b) => a.reduce((list, v, i) => (v === b[i] ? list : [...list, i]), []);

test('stock results match the game for the Corolla', () => {
  const run = snapshot(game, { ...defaultConfig('COROLLA'), dataset: 'installed' });
  assert.equal(run.vmax.toFixed(1), '201.2');
  assert.equal(run.rating.toFixed(3), '144.121');
  assert.deepEqual([run.accel, run.top, run.handling].map((v) => v.toFixed(3)), ['0.030', '0.030', '0.355']);
});

test('a profile is read with its name and cars', async () => {
  const save = await openSave(profile(), 'TESTER', ids);
  assert.equal(save.type, 'profile');
  assert.equal(save.profiles[0].name, 'TESTER');
  assert.deepEqual(save.profiles[0].cars.map((c) => [c.key, c.carId, c.parts.length]), [['career:1', 'COROLLA', 0], ['myCars:0', 'SKYLINE', upgraded.length]]);
});

test('damaged and foreign files are refused', async () => {
  const bytes = profile();
  bytes[2000] ^= 1;
  assert.throws(() => checkProfile(bytes), { key: 'save.damaged' });
  await assert.rejects(openSave(new Uint8Array(100), 'x', ids), { key: 'save.notProfile' });
});

test('opening a car without changing anything writes nothing', async () => {
  const save = await openSave(profile(), 'TESTER', ids);
  for (const car of save.profiles[0].cars) {
    assert.deepEqual(changesFor(game, openCar(game, 'installed', car)), {});
  }
});

test('a tuning change touches only that race type and the checksums', async () => {
  const bytes = profile();
  const save = await openSave(bytes, 'TESTER', ids);
  const car = save.profiles[0].cars.find((c) => c.carId === 'SKYLINE');
  let edit = switchCarMode(openCar(game, 'installed', car), 'drag');
  edit = { ...edit, config: { ...edit.config, tune: { ...edit.config.tune, s: { 9: 0.254 } } } };
  edit = switchCarMode(edit, 'drift');
  const changes = changesFor(game, edit);
  assert.deepEqual(Object.keys(changes), ['tunes']);
  assert.deepEqual(changes.tunes.map(Boolean), [false, true, false, false, false]);
  assert.equal(changes.tunes[1][9], 125);

  const out = await exportSave(changeCar(save, 'TESTER', car, changes, ids));
  const body = DATA + GROUPS.myCars.start + 20;
  const slider = body + 0x348 + 41 + 9;
  assert.deepEqual(changedAt(out, bytes).filter((i) => i >= DATA), [slider]);
  assert.ok(changedAt(out, bytes).every((i) => i === slider || (i >= 0x14 && i < 0x1c)));
  checkProfile(out);
});

test('changed parts and uniques are written with matching package levels; the rating stays', async () => {
  const save = await openSave(profile(), 'TESTER', ids);
  const car = save.profiles[0].cars.find((c) => c.carId === 'COROLLA');
  const edit = openCar(game, 'installed', car);
  edit.config = { ...edit.config, parts: undefined, levels: new Array(10).fill(3), uniques: { engine: true } };
  const next = changeCar(save, 'TESTER', car, changesFor(game, edit), ids);
  const written = next.profiles[0].cars.find((c) => c.carId === 'COROLLA');
  assert.deepEqual(written.parts, upgraded);
  assert.deepEqual(written.uniques, [0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
  assert.equal(written.rating, car.rating);
  assert.ok(written.levels.every((level) => level > 1 && level <= 3.001), written.levels.join());
});

test('a nfsu2.xyz ZIP keeps its other files byte for byte', async () => {
  const bytes = profile();
  const note = new TextEncoder().encode('settings stay as they are');
  const zip = await makeZip({ TESTER: bytes, 'settings.ini': note });
  const save = await openSave(zip, 'saves.zip', ids);
  assert.equal(save.type, 'zip');
  const car = save.profiles[0].cars.find((c) => c.carId === 'SKYLINE');
  const edit = openCar(game, 'original', car);
  edit.config = { ...edit.config, tune: { ...edit.config.tune, s: { 9: -0.5 } } };
  const out = await openSave(await exportSave(changeCar(save, save.profiles[0].path, car, changesFor(game, edit), ids)), 'saves.zip', ids);
  assert.deepEqual(out.entries.map((e) => e.name), save.entries.map((e) => e.name));
  assert.deepEqual([...out.entries[1].data], [...note]);
  assert.equal(out.profiles[0].cars.find((c) => c.carId === 'SKYLINE').tunes[0][9], 50);
});

test('tuning bytes survive the round trip', () => {
  const bytes = Array.from({ length: 41 }, (_, i) => (i * 7) % 201);
  assert.deepEqual(bytesFromTune(tuneFromBytes(bytes), bytes), bytes);
});

test('single parts can be added and removed', () => {
  const data = game.installed;
  const stageOne = installedParts(data, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
  const stageTwo = withPackage(data, stageOne, 4, 2);
  assert.deepEqual(levelsOf(data, stageTwo), [0, 0, 0, 0, 2, 0, 0, 0, 0, 0]);
  assert.deepEqual(togglePart(data, new Set(stageTwo), stageTwo[0], false), stageTwo.slice(1));
});

test('imported setups keep only valid part ids', () => {
  const config = sanitizeConfig(game, { ...defaultConfig('RX7'), parts: [5, 5, -1, 68, 2.5, 'x', 3] });
  assert.deepEqual(config.parts, [3, 5]);
});

test('own paint colours come from the kind 11 entries of MODPARTS.DAT, and nfsu2.xyz backups are told apart', async () => {
  const { customColours, isWebBackup } = await import('../src/save/web.js');
  const entry = (hash, flag, rgb, key) => {
    const e = new Uint8Array(32);
    const v = new DataView(e.buffer);
    v.setUint32(4, hash, true);
    e.set([0x3f, flag, ...rgb], 8);
    v.setUint32(16, key, true);
    v.setUint32(28, 11, true);
    return e;
  };
  const list = [entry(0x3455d6b, 0, [16, 12, 207], 0xb8bcbde4), entry(0x3455d6b, 1, [135, 0, 122], 0xb8bcbde4), entry(0x1234, 0, [1, 2, 3], 0xb8bcbde4)];
  const file = new Uint8Array(16 + list.length * 32);
  const v = new DataView(file.buffer);
  v.setUint32(0, 0x504d324e, true);
  v.setUint32(4, 1, true);
  v.setUint32(8, list.length, true);
  list.forEach((e, i) => file.set(e, 16 + i * 32));
  assert.deepEqual(customColours(file, 0x3455d6b), { 0x3f: { [0xb8bcbde4]: { colour: [16, 12, 207], shimmer: [135, 0, 122], flag: 0 } } });
  assert.deepEqual(customColours(null, 1), {});
  assert.ok(isWebBackup(['NFS Underground 2/A/A', 'settings.ini']));
  assert.ok(isWebBackup(['NFS Underground 2/A/MODPARTS.DAT']));
  assert.ok(!isWebBackup(['NFS Underground 2/A/A']));
});

test('custom cars of nfsu2.xyz come from MODPARTS.DAT (kind 12 names the car, kind 15 holds its changed parts)', async () => {
  const { customCars } = await import('../src/save/web.js');
  const entries = [
    // head, identity of slot 4 (custom car, base car, id), changed parts of that car
    [0x4448504d, 1, 2, 0, 3, 0, 0, 3],
    [0xa5, 0x60f35fdc, 0xdb7c, 0, 0x1ac92cf2, 7, 8, 12],
    [0xa5, 0x04030201, 11, 22, 33, 44, 0x1ac92cf2, 15],
    [0xa5, 0x00000005, 55, 0, 0, 0, 0x99999999, 15],
  ];
  const bytes = new Uint8Array(16 + entries.length * 32);
  const v = new DataView(bytes.buffer);
  v.setUint32(0, 0x504d324e, true); v.setUint32(4, 1, true); v.setUint32(8, entries.length, true);
  entries.forEach((e, i) => e.forEach((w, j) => v.setUint32(16 + i * 32 + j * 4, w, true)));
  const found = customCars(bytes).get(0xa5);
  assert.equal(found.car, 0x60f35fdc);
  assert.equal(found.base, 0xdb7c);
  // Entries of another car id are not taken.
  assert.deepEqual(found.overrides, [[1, 11], [2, 22], [3, 33], [4, 44]]);
});

test('writing a custom car keeps its identity and stores only the parts that differ from stock', async () => {
  const { customCars, identityTag, writeCustomCar } = await import('../src/save/web.js');
  const entries = [[0x4448504d, 1, 2, 0, 3, 0, 0, 3]];
  const bytes = new Uint8Array(16 + entries.length * 32);
  const v = new DataView(bytes.buffer);
  v.setUint32(0, 0x504d324e, true); v.setUint32(4, 1, true); v.setUint32(8, entries.length, true);
  entries.forEach((e, i) => e.forEach((w, j) => v.setUint32(16 + i * 32 + j * 4, w, true)));
  const stock = Array.from({ length: 170 }, (_, i) => 1000 + i);
  const keys = stock.slice();
  [1, 7, 16, 29, 30].forEach((s) => { keys[s] = 5000 + s; });
  const record = Uint8Array.from({ length: 2034 }, (_, i) => i % 251);
  const made = writeCustomCar(bytes, 0xa5, { car: 0x60f35fdc, base: 0xdb7c, keys, stock, record });
  const found = customCars(made).get(0xa5);
  assert.equal(found.car, 0x60f35fdc);
  assert.equal(found.base, 0xdb7c);
  assert.deepEqual(found.overrides.slice(0, 5), [[1, 5001], [7, 5007], [16, 5016], [29, 5029], [30, 5030]]);
  // Four parts to an entry; the last one fills up with slot 0xff and key 0, as the game writes it (backup of 2026-12-11).
  assert.deepEqual(found.overrides.slice(5), [[0xff, 0], [0xff, 0], [0xff, 0]]);
  // The identity carries the tag of the base car's record, and a rewrite keeps its id.
  assert.deepEqual(made.slice(16 + 32 + 20, 16 + 32 + 28), identityTag(record));
  const again = writeCustomCar(made, 0xa5, { car: 0x60f35fdc, base: 0xdb7c, keys: stock, stock, record });
  assert.equal(customCars(again).get(0xa5).id, found.id);
  assert.deepEqual(customCars(again).get(0xa5).overrides, []);
});

test('own colours are written as nfsu2.xyz keeps them: base entry with hue, shimmer entry, the tag of the car', async () => {
  const { customColours, hueOf, identityTag, mergeColours, writeOwnColours } = await import('../src/save/web.js');
  const bytes = new Uint8Array(16 + 32);
  const v = new DataView(bytes.buffer);
  v.setUint32(0, 0x504d324e, true); v.setUint32(4, 1, true); v.setUint32(8, 1, true);
  [0x4448504d, 1, 2, 0, 3, 0, 0, 3].forEach((w, j) => v.setUint32(16 + j * 4, w, true));
  const record = Uint8Array.from({ length: 2034 }, (_, i) => (i * 7) % 251);
  const made = writeOwnColours(bytes, 0x319a8ca1, 0x03455d6b, record, { 63: { 0xb8bcbde4: { colour: [16, 12, 207], shimmer: [135, 0, 122], flag: 0 } } });
  const hex = (at) => [...made.slice(at, at + 32)].map((b) => b.toString(16).padStart(2, '0')).join('');
  // As in a real backup of that colour, apart from the tag (bytes 20 to 27).
  const real = ['a18c9a316b5d45033f00100ccf00f100e4bdbcb8', 'a18c9a316b5d45033f0187007a010000e4bdbcb8'];
  assert.equal(hex(16 + 32).slice(0, 40), real[0]);
  assert.equal(hex(16 + 64).slice(0, 40), real[1]);
  assert.equal(hex(16 + 32).slice(56), '0b000000');
  assert.deepEqual(made.slice(16 + 32 + 20, 16 + 32 + 28), identityTag(record));
  const read = customColours(made, 0x03455d6b, 0x319a8ca1);
  assert.deepEqual(read[63][0xb8bcbde4], { colour: [16, 12, 207], shimmer: [135, 0, 122], flag: 0 });
  // Hues as the game stores them.
  assert.deepEqual([[227, 36, 27], [244, 244, 242], [0, 229, 255], [110, 0, 2], [26, 26, 26]].map(hueOf), [3, 60, 186, 359, 0]);
  // Changing the car's colours writes the same entries again with the new tag; other cars' entries stay.
  const merged = mergeColours(read, { 63: { 0xb8bcbde4: null }, 73: { 5: { colour: [1, 2, 3], shimmer: null } } });
  const again = writeOwnColours(made, 0x319a8ca1, 0x03455d6b, record, merged);
  assert.deepEqual(Object.keys(customColours(again, 0x03455d6b, 0x319a8ca1)), ['73']);
  assert.equal(again.length, 16 + 32 * 2);
  const other = writeOwnColours(made, 0x319a8ca2, 0x000ac6d1, record, { 63: { 9: { colour: [9, 9, 9], shimmer: null } } });
  assert.equal(other.length, made.length + 32);
});

test('the brake disc colour is the kind 19 entry (slot 0xff, key 0) and is read and written back byte for byte', async () => {
  const { customColours, writeOwnColours, identityTag } = await import('../src/save/web.js');
  const hex = 'a38c9a31eb137cf7ff0175000200000000000000eea5845f3b7cdf4013000000';
  const entry = Uint8Array.from(hex.match(/../g).map((h) => parseInt(h, 16)));
  const file = new Uint8Array(16 + 32);
  const v = new DataView(file.buffer);
  v.setUint32(0, 0x504d324e, true);
  v.setUint32(4, 1, true);
  v.setUint32(8, 1, true);
  file.set(entry, 16);
  const found = customColours(file, 0xf77c13eb);
  assert.deepEqual(found, { 0xff: { 0: { colour: [0x75, 0, 2], shimmer: null, flag: 1 } } });
  const handle = new DataView(entry.buffer).getUint32(0, true);
  const record = new Uint8Array(1000);
  const out = writeOwnColours(file, handle, 0xf77c13eb, record, found);
  const written = out.slice(16, 48);
  assert.equal(new DataView(written.buffer).getUint32(28, true), 19);
  assert.deepEqual([...written.slice(0, 20)], [...entry.slice(0, 20)]);
  assert.deepEqual([...written.slice(20, 28)], [...identityTag(record)]);
  assert.ok(identityTag(record).length === 8);
});

test('brake discs: one of the eight finishes by its number, or an own colour, as nfsu2.xyz keeps them (kind 19)', async () => {
  const { customColours, identityTag, writeOwnColours } = await import('../src/save/web.js');
  const { cleanOwn, ownFromList, ownToList } = await import('../src/planner/own.js');
  const empty = new Uint8Array(16);
  new DataView(empty.buffer).setUint32(0, 0x504d324e, true);
  new DataView(empty.buffer).setUint32(4, 1, true);
  const record = Uint8Array.from({ length: 2034 }, (_, i) => i % 251);
  const [handle, golf] = [0x319a8ca4, 0x00163087];
  const hex = (b, at) => Buffer.from(b.subarray(at, at + 32)).toString('hex');
  const tag = Buffer.from(identityTag(record)).toString('hex');
  // Bronze, the sixth finish: the number instead of the slot, nothing else (the Impreza of the backup of 2026-12-11).
  const bronze = writeOwnColours(empty, handle, golf, record, { 255: { 0: { colour: [0, 0, 0], shimmer: null, flag: 0, preset: 6 } } });
  assert.equal(hex(bronze, 16), `a48c9a3187301600060000000000000000000000${tag}13000000`);
  assert.deepEqual(customColours(bronze, golf, handle), { 255: { 0: { colour: [0, 0, 0], shimmer: null, flag: 0, preset: 6 } } });
  // An own colour, Metallic: slot 0xff, flag 1, the colour, hue 0 (the Golf of the same backup).
  const purple = writeOwnColours(bronze, handle, golf, record, { 255: { 0: { colour: [0x86, 0x3e, 0x94], shimmer: null, flag: 1 } } });
  assert.equal(new DataView(purple.buffer).getUint32(8, true), 1, 'the finish gives way to the own colour');
  assert.equal(hex(purple, 16), `a48c9a3187301600ff01863e9400000000000000${tag}13000000`);
  // The planner keeps the finish through its own colours, designs and plans.
  const own = cleanOwn({ 255: { 0: { preset: 6 } } });
  assert.equal(own[255][0].preset, 6);
  assert.deepEqual(ownFromList(ownToList(own)), own);
  assert.deepEqual(cleanOwn({ 255: { 0: { preset: 9 } } }), {}, 'there are eight finishes');
});

test('nitrous flame (kind 5, its number), own neon colours (kind 11 on the neon slot) and a new MODPARTS2.DAT, as nfsu2.xyz writes them', async () => {
  const { customColours, identityTag, newModParts, writeOwnColours, FLAME_SLOT } = await import('../src/save/web.js');
  const { cleanOwn, ownFromList, ownToList } = await import('../src/planner/own.js');
  // Header and head entry of a real MODPARTS.DAT (backup of 2026-12-11), two entries behind it.
  const modparts = new Uint8Array(16 + 3 * 32);
  modparts.set(Buffer.from('4e324d50010000000300000029000000', 'hex'));
  modparts.set(Buffer.from('4d5048448cb5840229000000' + '06d5709b34a62976' + '0000000000000000' + '03000000', 'hex'), 16);
  const second = newModParts(modparts);
  assert.equal(Buffer.from(second).toString('hex'), '4e324d500100000001000000290000004d5048448cb584022900000006d5709b34a6297600000000000000000300000' + '0');
  const record = Uint8Array.from({ length: 2034 }, (_, i) => (i * 3) % 251);
  const tag = Buffer.from(identityTag(record)).toString('hex');
  const [handle, supra] = [0x64ec2114, 0x03b8c48a];
  // The Supra of the backup: flame colour 4, underglow LIME as #9FFF38, engine neon YELLOW as #CCFF00.
  const own = { [FLAME_SLOT]: { 0: { preset: 4, colour: [0, 0, 0], shimmer: null, flag: 0 } }, 154: { [0xa5ab63d5]: { colour: [0x9f, 0xff, 0x38], shimmer: null, flag: 0 } }, 155: { [0xdc1df72a]: { colour: [0xcc, 0xff, 0x00], shimmer: null, flag: 0 } } };
  const bytes = writeOwnColours(second, handle, supra, record, own);
  const hexes = Array.from({ length: 3 }, (_, i) => Buffer.from(bytes.subarray(48 + i * 32, 80 + i * 32)).toString('hex')).sort();
  assert.deepEqual(hexes, [
    `1421ec648ac4b803040000000000000000000000${tag}05000000`,
    `1421ec648ac4b8039a009fff38005900d563aba5${tag}0b000000`,
    `1421ec648ac4b8039b00ccff000048002af71ddc${tag}0b000000`,
  ].sort());
  const read = customColours(bytes, supra, handle);
  assert.equal(read[FLAME_SLOT][0].preset, 4);
  assert.deepEqual(read[154][0xa5ab63d5].colour, [0x9f, 0xff, 0x38]);
  // The planner keeps the flame through plans and designs; there are nine colours.
  const kept = cleanOwn({ [FLAME_SLOT]: { 0: { preset: 4 } } });
  assert.equal(kept[FLAME_SLOT][0].preset, 4);
  assert.deepEqual(ownFromList(ownToList(kept)), kept);
  assert.deepEqual(cleanOwn({ [FLAME_SLOT]: { 0: { preset: 10 } } }), {});
});
