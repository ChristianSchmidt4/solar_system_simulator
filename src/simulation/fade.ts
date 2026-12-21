/** Haltezeit nach dem Ende einer Geste, bevor das Overlay ausblendet. */
export const GESTURE_HOLD_MS = 250;

/** Dauer des linearen Ein- und Ausblendens. */
export const FADE_MS = 250;

/**
 * Stärke 0…1 eines Overlays. Eine Geste blendet ein, hält nach ihrem Ende noch `GESTURE_HOLD_MS` und blendet dann
 * in `FADE_MS` aus. Eine erneute Geste während des Ausblendens blendet von der aktuellen Stärke aus wieder ein.
 * `pinned` hält das Overlay dauerhaft (Checkbox). Zum sofortigen Ausschalten dient `cut`.
 */
export class OverlayFade {
  private level = 0;
  private holdLeftMs = 0;

  update(dtMs: number, pinned: boolean, gesture: boolean): number {
    if (pinned || gesture) {
      this.holdLeftMs = gesture ? GESTURE_HOLD_MS : 0;
      this.level = Math.min(1, this.level + dtMs / FADE_MS);
      return this.level;
    }
    const held = Math.min(this.holdLeftMs, dtMs);
    this.holdLeftMs -= held;
    this.level = Math.max(0, this.level - (dtMs - held) / FADE_MS);
    return this.level;
  }

  cut(): void {
    this.level = 0;
    this.holdLeftMs = 0;
  }
}
