// A raw LZMA (LZMA1) decoder, after the reference decoder of the LZMA SDK (public domain): range coder, literals
// with lc/lp/pb, matches and repeated matches. nfsu2.xyz packs its vinyl pictures with it (SLIM blocks, nfs.js).

const TOP = 1 << 24;

/** `size` bytes unpacked from the raw stream `src` (no header), with the literal and position settings of the stream. */
export function unLzma(src, size, { lc, lp, pb }) {
  const out = new Uint8Array(size);
  let at = 1; // the first byte of the range coder is always 0
  let range = 0xffffffff;
  let code = 0;
  for (let i = 0; i < 4; i++) code = ((code << 8) | src[at++]) >>> 0;
  const normalize = () => {
    if (range < TOP) {
      range = (range << 8) >>> 0;
      code = ((code << 8) | (src[at++] ?? 0)) >>> 0;
    }
  };
  const bit = (probs, i) => {
    const p = probs[i];
    const bound = (range >>> 11) * p;
    let b;
    if (code < bound) {
      range = bound;
      probs[i] = p + ((2048 - p) >>> 5);
      b = 0;
    } else {
      range -= bound;
      code -= bound;
      probs[i] = p - (p >>> 5);
      b = 1;
    }
    normalize();
    return b;
  };
  const direct = (count) => {
    let result = 0;
    for (let i = 0; i < count; i++) {
      range >>>= 1;
      let b = 0;
      if (code >= range) {
        code -= range;
        b = 1;
      }
      result = ((result << 1) | b) >>> 0;
      normalize();
    }
    return result;
  };
  const probs = (count) => new Uint16Array(count).fill(1024);
  const tree = (p, base, bits) => {
    let m = 1;
    for (let i = 0; i < bits; i++) m = (m << 1) + bit(p, base + m);
    return m - (1 << bits);
  };
  const reverse = (p, base, bits) => {
    let m = 1;
    let symbol = 0;
    for (let i = 0; i < bits; i++) {
      const b = bit(p, base + m);
      m = (m << 1) + b;
      symbol |= b << i;
    }
    return symbol;
  };
  const lengths = () => {
    const choice = probs(2);
    const low = probs(16 << 3);
    const mid = probs(16 << 3);
    const high = probs(256);
    return (posState) => {
      if (!bit(choice, 0)) return tree(low, posState << 3, 3);
      if (!bit(choice, 1)) return 8 + tree(mid, posState << 3, 3);
      return 16 + tree(high, 0, 8);
    };
  };

  const literals = probs(0x300 << (lc + lp));
  const isMatch = probs(12 << 4);
  const isRep = probs(12);
  const isRepG0 = probs(12);
  const isRepG1 = probs(12);
  const isRepG2 = probs(12);
  const isRep0Long = probs(12 << 4);
  const slots = probs(4 << 6);
  const special = probs(115);
  const align = probs(16);
  const matchLength = lengths();
  const repLength = lengths();
  const pbMask = (1 << pb) - 1;
  const lpMask = (1 << lp) - 1;

  let state = 0;
  let rep0 = 0;
  let rep1 = 0;
  let rep2 = 0;
  let rep3 = 0;
  let pos = 0;
  while (pos < size) {
    const posState = pos & pbMask;
    if (!bit(isMatch, (state << 4) + posState)) {
      const previous = pos ? out[pos - 1] : 0;
      const base = 0x300 * (((pos & lpMask) << lc) + (previous >> (8 - lc)));
      let symbol = 1;
      if (state >= 7) {
        let matchByte = out[pos - rep0 - 1];
        do {
          const matchBit = (matchByte >> 7) & 1;
          matchByte <<= 1;
          const b = bit(literals, base + ((1 + matchBit) << 8) + symbol);
          symbol = (symbol << 1) | b;
          if (matchBit !== b) break;
        } while (symbol < 0x100);
      }
      while (symbol < 0x100) symbol = (symbol << 1) | bit(literals, base + symbol);
      out[pos++] = symbol - 0x100;
      state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
      continue;
    }
    let length;
    if (bit(isRep, state)) {
      if (!pos) throw new Error('LZMA: a repeat before any data');
      if (!bit(isRepG0, state)) {
        if (!bit(isRep0Long, (state << 4) + posState)) {
          state = state < 7 ? 9 : 11;
          out[pos] = out[pos - rep0 - 1];
          pos++;
          continue;
        }
      } else {
        let distance;
        if (!bit(isRepG1, state)) distance = rep1;
        else {
          if (!bit(isRepG2, state)) distance = rep2;
          else {
            distance = rep3;
            rep3 = rep2;
          }
          rep2 = rep1;
        }
        rep1 = rep0;
        rep0 = distance;
      }
      length = repLength(posState);
      state = state < 7 ? 8 : 11;
    } else {
      rep3 = rep2;
      rep2 = rep1;
      rep1 = rep0;
      length = matchLength(posState);
      state = state < 7 ? 7 : 10;
      const slot = tree(slots, Math.min(length, 3) << 6, 6);
      if (slot < 4) rep0 = slot;
      else {
        const bits = (slot >> 1) - 1;
        let distance = ((2 | (slot & 1)) << bits) >>> 0;
        if (slot < 14) distance += reverse(special, distance - slot, bits);
        else distance += ((direct(bits - 4) << 4) >>> 0) + reverse(align, 0, 4);
        rep0 = distance >>> 0;
        if (rep0 === 0xffffffff) break; // end marker
      }
      if (rep0 >= pos) throw new Error('LZMA: a match before the start');
    }
    length += 2;
    for (let i = 0; i < length && pos < size; i++, pos++) out[pos] = out[pos - rep0 - 1];
  }
  return out;
}
