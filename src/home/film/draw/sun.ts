/** Where the evening light and the wind come from. */

/** Compass direction and height of the sun in degrees, at about 7:25 p.m. on July 15 in Williams Bay. The files in `files/` were made for it. */
export const SUN_AT: readonly [azimuth: number, height: number] = [290, 10];
/** The way to the sun: east, up and south. */
export const SUN: readonly [x: number, y: number, z: number] = (() => {
  const [azimuth, up] = SUN_AT.map((a) => (a * Math.PI) / 180);
  return [
    Math.sin(azimuth) * Math.cos(up),
    Math.sin(up),
    -Math.cos(azimuth) * Math.cos(up),
  ];
})();
/** The way the breeze blows, as x and z. It comes from the west-southwest, as it often does here in summer. */
export const WIND: readonly [x: number, z: number] = (() => {
  const from = (250 * Math.PI) / 180;
  return [-Math.sin(from), Math.cos(from)];
})();
