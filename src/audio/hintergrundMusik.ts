const SOURCE = `${import.meta.env.BASE_URL}audio/space-ambient-background-music.mp3`;
const VOLUME = 0.35;
const TOGGLE_FADE_MS = 800;
const FADE_STEP_MS = 100;

/** Ein Stück in Endlosschleife. Der Browser verlangt eine Nutzeraktion vor dem Abspielen. */
export class BackgroundMusic {
  private readonly player = new Audio();
  private fadeTimer: number | undefined;
  private enabled = false;

  constructor() {
    this.player.src = SOURCE;
    this.player.loop = true;
    this.player.preload = 'none';
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) this.start();
    else this.stop();
  }

  private start(): void {
    this.player.volume = 0;
    this.fade(VOLUME, TOGGLE_FADE_MS);
    this.player.play().catch(() => this.awaitGesture());
  }

  private stop(): void {
    this.removeGestureListeners();
    this.fade(0, TOGGLE_FADE_MS, () => this.player.pause());
  }

  private fade(to: number, durationMs: number, onDone?: () => void): void {
    this.stopFade();
    const from = this.player.volume;
    const steps = Math.max(1, Math.round(durationMs / FADE_STEP_MS));
    let step = 0;
    this.fadeTimer = window.setInterval(() => {
      step += 1;
      this.player.volume = from + (to - from) * (step / steps);
      if (step >= steps) {
        this.stopFade();
        onDone?.();
      }
    }, FADE_STEP_MS);
  }

  private stopFade(): void {
    if (this.fadeTimer === undefined) return;
    window.clearInterval(this.fadeTimer);
    this.fadeTimer = undefined;
  }

  private awaitGesture(): void {
    document.addEventListener('pointerdown', this.onGesture);
    document.addEventListener('keydown', this.onGesture);
  }

  private removeGestureListeners(): void {
    document.removeEventListener('pointerdown', this.onGesture);
    document.removeEventListener('keydown', this.onGesture);
  }

  private readonly onGesture = (): void => {
    this.removeGestureListeners();
    if (this.enabled) this.start();
  };
}
