// nfsu2.xyz's vinyl packs (VPAK with SLIM blocks), read with a made-up picture: no file of the game or the mod in here.
import assert from 'node:assert/strict';
import test from 'node:test';
import { image, unSlim, vinylPack } from '../src/planner/game/nfs.js';

// Raw LZMA (lc 2, lp 0, pb 0) of a 512x512 eight bit picture as a SLIM block keeps it: palette (entry i = i, 255 - i,
// 7i, 255 in BGRA), description (key 0x12345678, pixels then palette, format 41), then the pixels as palette ranks
// (pixel k = rank k % 256). Sorted by green the ranks run backwards: rank r is entry 255 - r.
const STREAM = Buffer.from('000041e0fbb92cc23429452272166cada14f77a43c63e334ccf82e9ae9f0e2aef1c447f9b1e643fb1ff01ecf5d7d7153c67464c2714d6d0a48f4122314cc059c3d828c16061fb107e5cafca45d4f560abfd3015530690cf9231c069b065be6ba8127bfa6c1ff2dde51b7c36815084adc0a8adb733b6e65c3576a16620331e330cb5abdb73579ed52730ec7cf85f9691b4f090403d95a4dd86dc75c77b48fa720486014ada72d4d2342887af7b9d71206d5df92169b14abd56a0f5a5f9bce047b1e6bd7d9f9391d8648f4959034e8d63e7a75794629946097f7ce8ea4665a245fd751befdea0d2edf3314e94b744ffb651816054bbdd0343963380df193155ed3b6ce9a9178213b3146bdbcfee98fe8e973706f59c0b4537683fa8528db6178560a535fc159960bfa4abe55bf16ceb73f27c54b82d3005237f81f46a1b7649718b215fb2307aa5de10f64c611573a91efb67c8f7e89614f84e51c91fdeb7f4c225de05cd1c0b61c333e044008d9bb132a95a2664ce4a9773f499848321d5b728b7be949898b314825e28aefdc68f6e1c49b16d584d4adc726713f55dcbf082a2072777a4ebbb21a3c1a49cf3e0c62b74629e51f876bd2121a371dcc36d3e36e038010452024dfa3cec3b53d9b8ab2b5c6118281fe31832ada7b474f0cf8b05656b5d119a35a3e5326b123f8a524ddb77f1b84f141805b6d593b27b93468f6b515d2384a3c9db0c0b96535ac1e010ca2bfe13184c3e3adeb7dedbdb92cc9e023f24b2c905a4f53fa978b2f00986700f76d206f89ca055f4075f350bbad20705ef0279d6f8d85825a3b220d91627a73ea31d23db27b0befbe7d16b6eb2a5775599bb284167a99399562127fed18ca96ea8432bb37cd4bf15c81c12a57ac3f95282cb55862218ea9c8c4d723fc30853656721d88c6111ec0028b51f086b50e95feed274b34d35079d335cb8a87b3ded1a20732d095948c47015833ddcc01930314e749916930350fdbee5804f4c54040cf4fe14b70a8f8aa209e1d3073b99150ad7001c9a5f9514883ce7ce0ffdc28e4853327634ccd16ea323c7b7086b112480523e4ee94c6c807e3c6ed1d216d33ed900b6f49cef9a73381d77ab93050d65c5ffcd876e6ac6d67419d92f5cc66c671f53554a5815b676bbd9d4b96667d38dbbe0ee7e2758f91fb550c38286b6dc3825498bf91df4b757e7a445c3589ce965f2f5bd2907f09599a279342c753a1a5b4f38195d05899cd8930c55cb92c6e65da5bd50968adb49ede4c550c74fdf05ae29b11f1db04e8c28961314178bc4989bc5b8ac32c699ec9cffe35de52675c53f57f03fd8dabf7de72094eb726111195e4870cb3d8e0fe1467689ae1535b76d7f04f1ef4615cc4f85f96008a29581b81193829a718cc30b3ab83cf2567df35dce85dd6b64c23a27a4fe42268e1abf695370eef62d2bb134ea9e7d96d23dfad0f9873373789623730e81b052ea3e9ad90c2a47b9a2cc3879a0b1722721151a0025f25029caf286f7d71fa0f7b7f0346651cfc8a03f8f4c3c3a1fd79f4ec3d180a12c6d9066a1b16702584f91991ad5ef22ed4a698694948d1ac52767847ac0498b833539ee5d36c01ab066577954cc1cebd0699258854d21010e5c2e6aa881ba34ecda6677456839c046eccbdd9e88aad972dff2eeb9a1dbaceb127185c57c52316e2121fffba98ea80', 'hex');

function slim() {
  const out = new Uint8Array(24 + STREAM.length);
  const v = new DataView(out.buffer);
  out.set(Buffer.from('SLIM'));
  out[4] = 1;
  v.setUint32(8, 263324, true);
  v.setUint32(12, out.length, true);
  v.setUint32(16, STREAM.length, true);
  out[20] = 2; // the pixels are ranks
  out[21] = 2; // lc 2, lp 0, pb 0
  out.set(STREAM, 24);
  return out;
}

test('a SLIM block unpacks to the game\'s layout: pixels as palette entries, then palette and description', () => {
  const block = unSlim(slim());
  assert.equal(block.length, 263324);
  for (const k of [0, 1, 255, 256, 1000, 262143]) assert.equal(block[k], 255 - (k % 256));
  assert.deepEqual([...block.subarray(262144, 262148)], [0, 255, 0, 255]);
  const picture = image(block);
  assert.equal(picture.width, 512);
  // Pixel 1 is entry 254: B 254, G 1, R 242 (7 * 254 & 255).
  assert.deepEqual([...picture.rgba.subarray(4, 8)], [242, 1, 254, 255]);
});

test('a vinyl pack finds each SLIM block by the size its table names', () => {
  const block = slim();
  const table = new Uint8Array(8 + 24);
  const t = new DataView(table.buffer);
  t.setUint32(0, 0x33310003, true);
  t.setUint32(4, 24, true);
  [0x12345678, 0x99999999, block.length, 263324, 0x100, 0].forEach((w, i) => t.setUint32(8 + i * 4, w, true));
  // The containers still claim the game file's sizes, far beyond the pack.
  const inner = new Uint8Array(8 + table.length);
  new DataView(inner.buffer).setUint32(0, 0xb3310000, true);
  new DataView(inner.buffer).setUint32(4, 1 << 20, true);
  inner.set(table, 8);
  const outer = new Uint8Array(8 + inner.length);
  new DataView(outer.buffer).setUint32(0, 0xb3300000, true);
  new DataView(outer.buffer).setUint32(4, 1 << 24, true);
  outer.set(inner, 8);
  const pack = new Uint8Array(32 + outer.length + 64 + block.length);
  pack.set(Buffer.from('VPAK'));
  new DataView(pack.buffer).setUint32(16, outer.length, true);
  pack.set(outer, 32);
  pack.set(block, 32 + outer.length + 64);
  const read = vinylPack(pack);
  assert.equal(read.entries.size, 1);
  assert.equal(read.block(0x12345678)[1], 254);
});
