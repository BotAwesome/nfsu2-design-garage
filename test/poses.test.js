import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, hinge, readAnimations, topAt } from '../src/planner/game/poses.js';

/** One PARTS_ANIMATIONS.bin chunk (id 0xe34010) holding a `<name>_q` quaternion track from closed
 * (identity) through `steps` more keys, the last turned by `angle` about `axis`. */
function animationChunk(name, axis, angle, steps = 4) {
  const header = Buffer.alloc(16); // leading bytes before the name text, as the real file has
  const text = Buffer.from(`${name}_q\0`, 'ascii');
  // The real .data section aligns what follows the name to 4 bytes; pad the same way, or the
  // reader's 4-byte-aligned scan for the quaternion keys walks right past them.
  const pad = Buffer.alloc((4 - ((header.length + text.length) % 4)) % 4);
  const keys = Buffer.alloc(steps * 16);
  const [x, y, z] = axis;
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * (angle / 2);
    const s = Math.sin(t);
    keys.writeFloatLE(i === 0 ? 0 : x * s, i * 16);
    keys.writeFloatLE(i === 0 ? 0 : y * s, i * 16 + 4);
    keys.writeFloatLE(i === 0 ? 0 : z * s, i * 16 + 8);
    keys.writeFloatLE(Math.cos(t), i * 16 + 12);
  }
  const body = Buffer.concat([header, text, pad, keys]);
  const out = Buffer.alloc(8 + body.length);
  out.writeUInt32LE(0xe34010, 0);
  out.writeUInt32LE(body.length, 4);
  body.copy(out, 8);
  return out;
}

test('animations are read as the widest turn about an axis', () => {
  const file = Buffer.concat([
    animationChunk('GOLF_ZAM_TRUNK_REG', [0, 1, 0], Math.PI / 2),
    animationChunk('GOLF_ZAM_LEFT_DOOR_SCISSOR', [0, 0, -1], 1.1),
    Buffer.from([1, 2, 3, 4]), // a chunk of another kind, skipped
  ]);
  const found = readAnimations(new Uint8Array(file));
  assert.equal(found.size, 2);
  const trunk = found.get('TRUNK_REG');
  assert.ok(Math.abs(trunk.angle - Math.PI / 2) < 1e-4);
  assert.ok(Math.abs(trunk.axis[1] - 1) < 1e-4);
  const door = found.get('LEFT_DOOR_SCISSOR');
  assert.ok(Math.abs(door.angle - 1.1) < 1e-4);
  assert.ok(Math.abs(door.axis[2] + 1) < 1e-4);
});

test('readAnimations ignores chunks with no closed-to-open quaternion track', () => {
  const file = Buffer.concat([Buffer.alloc(40, 0), animationChunk('GOLF_ZAM_HOOD_REG', [0, -1, 0], 0.5)]);
  const found = readAnimations(new Uint8Array(file));
  assert.equal(found.size, 1);
  assert.ok(found.has('HOOD_REG'));
});

test('hinge turns points and normals about an axis through a pivot, leaving the pivot fixed', () => {
  const turn = hinge([0, 0, 1], Math.PI / 2, [1, 0, 0]);
  const [p, n] = turn([2, 0, 0], [1, 0, 0]);
  assert.ok(Math.abs(p[0] - 1) < 1e-9);
  assert.ok(Math.abs(p[1] - 1) < 1e-9);
  assert.ok(Math.abs(p[2]) < 1e-9);
  assert.ok(Math.abs(n[0]) < 1e-9);
  assert.ok(Math.abs(n[1] - 1) < 1e-9);
  const [pivot] = turn([1, 0, 0], [0, 1, 0]);
  assert.ok(Math.abs(pivot[0] - 1) < 1e-9 && Math.abs(pivot[1]) < 1e-9 && Math.abs(pivot[2]) < 1e-9);
});

test('hinge keeps a rotation length-preserving for an arbitrary axis', () => {
  const axis = [1, 2, -1].map((v) => v / Math.sqrt(6));
  const turn = hinge(axis, 0.7, [0, 0, 0]);
  const [p] = turn([3, -1, 2], [0, 0, 1]);
  const before = Math.hypot(3, -1, 2), after = Math.hypot(...p);
  assert.ok(Math.abs(before - after) < 1e-9);
});

test('boxOf finds the low and high corner of a model made of 9-float vertices', () => {
  const vertices = new Float32Array([
    -1, 2, 0.5, 0, 0, 1, 0, 0, 0,
    3, -4, 1.5, 0, 0, 1, 0, 0, 0,
    0, 0, -2, 0, 0, 1, 0, 0, 0,
  ]);
  const { low, high } = boxOf({ vertices });
  assert.deepEqual(low, [-1, -4, -2]);
  assert.deepEqual(high, [3, 2, 1.5]);
});

test('topAt finds the highest point near a given x', () => {
  const vertices = new Float32Array([
    2.0, 0, 0.3, 0, 0, 1, 0, 0, 0, // near x=2, low
    2.02, 0, 0.9, 0, 0, 1, 0, 0, 0, // near x=2, high: the one topAt should find
    5.0, 0, 5.0, 0, 0, 1, 0, 0, 0, // far away, ignored
  ]);
  assert.ok(Math.abs(topAt({ vertices }, 2.0) - 0.9) < 1e-6);
  assert.equal(topAt({ vertices }, 4.9), null);
});
