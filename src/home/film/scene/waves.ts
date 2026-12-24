import type { Pixels } from "../draw/painter";
import { STEEPEST } from "../draw/codes";
import { mulberry } from "./kit";

/** Turns strengths of waves into the waves themselves, line by line, in place (the fast Fourier transform). `step` is the way from one number to the next, and `line` the way to the next line. */
function mixDown(
  re: Float32Array,
  im: Float32Array,
  step: number,
  line: number,
  n: number,
) {
  const cos = Float32Array.from({ length: n / 2 }, (_, k) =>
      Math.cos((2 * Math.PI * k) / n),
    ),
    sin = Float32Array.from({ length: n / 2 }, (_, k) =>
      Math.sin((2 * Math.PI * k) / n),
    );
  // Every number trades places with the one that has the same digits, in twos, from back to front.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j)
      for (let l = 0; l < n; l++) {
        const a = l * line + i * step,
          b = l * line + j * step,
          x = re[a],
          y = im[a];
        re[a] = re[b];
        im[a] = im[b];
        re[b] = x;
        im[b] = y;
      }
  }
  for (let long = 2; long <= n; long <<= 1) {
    const half = long >> 1,
      turn = n / long,
      over = half * step;
    for (let l = 0; l < n; l++)
      for (let i = 0; i < n; i += long)
        for (let k = 0, a = l * line + i * step; k < half; k++, a += step) {
          const c = cos[k * turn],
            s = sin[k * turn],
            b = a + over,
            x = re[b] * c - im[b] * s,
            y = re[b] * s + im[b] * c;
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
  }
}

/**
 * Wind waves on a square that repeats, made of thousands of small ones that run mostly the way it blows, as on a real lake. Red and green say how the water
 * leans along the wind and across it. Blue and alpha hold their squares, so that smaller copies still know how rough the lake is where single waves have become too small to see.
 */
export function makeWaves(size = 256): Pixels {
  const random = mulberry(29),
    all = size * size,
    // How strong each wave is, as a size and where along the wave it starts.
    a = new Float32Array(all),
    b = new Float32Array(all),
    signed = (i: number) => (i < size / 2 ? i : i - size),
    most = size * 0.45,
    short = size * 0.3;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = signed(i),
        y = signed(j),
        k = Math.sqrt(x * x + y * y);
      if (k < 3 || k > most) continue;
      // Waves of every length are about equally steep. Few run across the wind, and hardly any against it.
      const along = x / k,
        q = k / short,
        strong =
          ((0.12 + 0.88 * along * along) * (along > 0 ? 1 : 0.3)) /
          (k * k * (1 + q * q * q * q)),
        // Two normally spread random numbers.
        far = strong * Math.sqrt(-2 * Math.log(1 - random())),
        way = 2 * Math.PI * random();
      a[j * size + i] = far * Math.cos(way);
      b[j * size + i] = far * Math.sin(way);
    }
  // Both ways of leaning come out of one go: the real numbers are along the wind, and the imaginary ones across it.
  const along = new Float32Array(all),
    across = new Float32Array(all);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const n = j * size + i,
        against = ((size - j) % size) * size + ((size - i) % size),
        x = signed(i),
        y = signed(j),
        p = a[n] - a[against],
        q = b[n] + b[against];
      along[n] = x * p - y * q;
      across[n] = x * q + y * p;
    }
  mixDown(along, across, 1, size, size);
  mixDown(along, across, size, 1, size);
  let sum = 0;
  for (let i = 0; i < all; i++)
    sum += along[i] * along[i] + across[i] * across[i];
  const one = Math.sqrt(sum / all) * STEEPEST,
    data = new Uint8Array(4 * all);
  for (let i = 0; i < all; i++) {
    const u = Math.max(-1, Math.min(1, along[i] / one)),
      v = Math.max(-1, Math.min(1, across[i] / one));
    data[4 * i] = 127.5 + 127.5 * u + 0.5;
    data[4 * i + 1] = 127.5 + 127.5 * v + 0.5;
    data[4 * i + 2] = 255 * u * u + 0.5;
    data[4 * i + 3] = 255 * v * v + 0.5;
  }
  return { width: size, height: size, data };
}
