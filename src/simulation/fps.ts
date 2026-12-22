/** Mittelungsfenster der Bildratenanzeige in Millisekunden. */
export const FPS_WINDOW_MS = 500;

/** Zählt Frames und liefert alle `FPS_WINDOW_MS` die mittlere Bildrate, sonst `null`. */
export class FpsCounter {
  private elapsedMs = 0;
  private frames = 0;

  push(dtMs: number): number | null {
    this.elapsedMs += dtMs;
    this.frames += 1;
    if (this.elapsedMs < FPS_WINDOW_MS) return null;
    const fps = (this.frames * 1000) / this.elapsedMs;
    this.elapsedMs = 0;
    this.frames = 0;
    return fps;
  }

  reset(): void {
    this.elapsedMs = 0;
    this.frames = 0;
  }
}

/** Anzeigetext, z. B. „FPS: 60“. */
export function formatFps(fps: number): string {
  return `FPS: ${Math.round(fps)}`;
}
