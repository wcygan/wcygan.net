/** How many pictures go by before the next question, and how much of 255 a color has to change to be news. */
const EVERY = 8,
  NEWS = 3;

/** The average color along the upper edge of the picture. It asks the graphics card for it and hears the answer one or two pictures later, so nothing ever waits. */
export class UpperEdge {
  private readonly buffer: WebGLBuffer;
  private asked: WebGLSync | null = null;
  private row = new Uint8Array(0);
  private rest = EVERY;
  private known = [0, 0, 0];

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.buffer = gl.createBuffer();
  }

  /** To be called right after each picture. `below` is how far under the edge to look, in dots of the canvas. Returns red, green and blue from 0 to 255 whenever they have changed. */
  look(below: number): number[] | null {
    const { gl, buffer, asked } = this;
    if (!asked) {
      if (this.rest-- > 0) return null;
      const { width, height } = gl.canvas;
      if (this.row.length !== width * 4) this.row = new Uint8Array(width * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, width * 4, gl.STREAM_READ);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(
        0,
        Math.max(0, height - 1 - Math.round(below)),
        width,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        0,
      );
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.asked = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      return null;
    }
    if (gl.getSyncParameter(asked, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
    gl.deleteSync(asked);
    this.asked = null;
    this.rest = EVERY;
    const { row, known } = this,
      sum = [0, 0, 0];
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, row);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    row.forEach((n, i) => {
      if (i % 4 < 3) sum[i % 4] += n;
    });
    const now = sum.map((n) => Math.round((n * 4) / row.length));
    return now.some((n, i) => Math.abs(n - known[i]) >= NEWS)
      ? (this.known = now)
      : null;
  }
}
