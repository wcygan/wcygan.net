/** Occasionally check whether the GPU finished an ordinary frame in time. Never draw a test frame or wait for a pixel. */
export class FrameBudget {
  private fence: WebGLSync | null = null;
  private timer = 0;
  private answer?: boolean;
  private checked = false;
  private misses = 0;
  private started = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {}

  begin() {
    if (!this.checked && (this.answer !== undefined || this.fence))
      this.reset();
    this.checked = false;
    this.started = performance.now();
  }

  /** Ask after drawing. On the next frame, return the answer from the timer. */
  fits = (ms: number): boolean | undefined => {
    this.checked = true;
    if (this.answer !== undefined) {
      const answer = this.answer;
      this.answer = undefined;
      // One late timer or an unusually heavy frame should not soften the picture.
      if (answer || ++this.misses >= 2) {
        this.misses = 0;
        return answer;
      }
    }
    if (this.fence) return;
    const { gl, started } = this;
    if (performance.now() - started >= ms) return false;
    const fence = (this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    if (!fence) return false;
    gl.flush();
    // WebKit can deliver a timer several milliseconds late, even at 120 Hz.
    // Reserve at least 4 ms for it and allow for whole-millisecond timestamps.
    const left = started + Math.min(ms * 0.75, ms - 4) - performance.now();
    this.timer = window.setTimeout(() => {
      this.answer =
        performance.now() - started <= Math.ceil(ms) &&
        gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
      gl.deleteSync(fence);
      this.fence = null;
    }, left);
  };

  reset() {
    if (this.fence) {
      clearTimeout(this.timer);
      this.gl.deleteSync(this.fence);
      this.fence = null;
    }
    this.answer = undefined;
    this.misses = 0;
  }
}
