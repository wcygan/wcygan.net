/** How many columns at each end share the difference. */
const SIDE = 32;

/** Brings the two ends of a picture together that goes all the way around, so nobody sees where it begins. Making a file small leaves a step there, because it treats each end by itself. */
export function close(picture: Uint8Array, width: number, channels: number) {
  const { buffer, byteOffset, length } = picture,
    data = new Uint8ClampedArray(buffer, byteOffset, length);
  for (let row = 0; row < length; row += width * channels)
    for (let c = row; c < row + channels; c++) {
      const last = c + (width - 1) * channels,
        half = (data[c] - data[last]) / 2;
      for (let x = 0; half && x < SIDE; x++) {
        const share = half * (1 - x / SIDE);
        data[c + x * channels] -= share;
        data[last - x * channels] += share;
      }
    }
}
