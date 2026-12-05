// How doors, hood and trunk open: CARS/<car>/PARTS_ANIMATIONS.bin holds one animation per moving part
// (`<CAR>_ZAM_TRUNK_REG`, `<CAR>_ZAM_LEFT_DOOR_SCISSOR`, ...), each a list of rotations from closed to
// open. Only the widest rotation is kept here; where the part turns about, the model's own edge says.

import * as nfs from './nfs.js';

const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

/** The animations of a car by name (`TRUNK_REG`, `LEFT_DOOR_SCISSOR`, ...): {axis, angle} in car space. */
export function readAnimations(b) {
  const found = new Map();
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 0; at + 8 <= b.length;) {
    const id = nfs.u32(b, at), size = nfs.u32(b, at + 4);
    const body = b.subarray(at + 8, Math.min(b.length, at + 8 + size));
    at += 8 + size;
    if (id !== 0xe34010) continue;
    const text = ascii(body, 0, body.length);
    const name = text.match(/_ZAM_([A-Z0-9_]+?)_q\0/)?.[1];
    if (!name) continue;
    // The rotations are unit quaternions (x, y, z, w), the first one closed.
    const quaternion = (o) => [0, 4, 8, 12].map((k) => view.getFloat32(body.byteOffset - b.byteOffset + o + k, true));
    let widest = null;
    for (let o = 0; o + 16 <= body.length; o += 4) {
      const q = quaternion(o);
      if (q[0] !== 0 || q[1] !== 0 || q[2] !== 0 || q[3] !== 1) continue;
      for (let k = o; k + 16 <= body.length; k += 16) {
        const r = quaternion(k);
        if (!r.every((v) => Math.abs(v) <= 1.0001) || Math.abs(r.reduce((s, v) => s + v * v, 0) - 1) > 1e-3) break;
        if (!widest || Math.abs(r[3]) < Math.abs(widest[3])) widest = r;
      }
      if (widest) break;
    }
    if (!widest || widest[3] > 0.9999) continue;
    const half = Math.acos(Math.min(1, Math.max(-1, widest[3])));
    const s = Math.sin(half);
    found.set(name, { axis: widest.slice(0, 3).map((v) => v / s), angle: 2 * half });
  }
  return found;
}

/** A turn by `angle` about `axis` through `pivot`, as a move for car3d's parts (points and normals). */
export function hinge(axis, angle, pivot) {
  const [x, y, z] = axis;
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const m = [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
  const turn = (v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  return (p, n) => {
    const r = turn([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]]);
    return [[r[0] + pivot[0], r[1] + pivot[1], r[2] + pivot[2]], turn(n)];
  };
}

/** The box of a model's points: {low, high}. */
export function boxOf(model) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < model.vertices.length; v += 9) {
    for (let a = 0; a < 3; a++) {
      low[a] = Math.min(low[a], model.vertices[v + a]);
      high[a] = Math.max(high[a], model.vertices[v + a]);
    }
  }
  return { low, high };
}

/** The highest point of a model near one end along x (`end` is the x of that end). */
export function topAt(model, end, reach = 0.08) {
  let top = -Infinity;
  for (let v = 0; v < model.vertices.length; v += 9) if (Math.abs(model.vertices[v] - end) < reach) top = Math.max(top, model.vertices[v + 2]);
  return Number.isFinite(top) ? top : null;
}
