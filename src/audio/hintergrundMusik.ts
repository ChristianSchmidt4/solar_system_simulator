import { PLAYLIST, pickNextIndex } from './playlist';

const VOLUME = 0.35;
const TOGGLE_FADE_MS = 800;
const CROSSFADE_S = 4;
const FADE_STEP_MS = 100;

/** Zufällige Playlist in Endlosschleife mit überblendeten Titeln. Der Browser verlangt eine Nutzeraktion vor dem Abspielen. */
export class BackgroundMusic {
  private readonly players = [new Audio(), new Audio()];
  private readonly ramps = new Map<HTMLAudioElement, number>();
  private active = 0;
  private current: number | undefined;
  private enabled = false;

  constructor() {
    for (const player of this.players) {
      player.preload = 'auto';
      player.addEventListener('timeupdate', () => this.checkHandover(player));
      player.addEventListener('ended', () => this.handOver(player));
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) this.start();
    else this.stop();
  }

  private start(): void {
    const player = this.players[this.active];
    if (this.current === undefined) {
      this.current = pickNextIndex(PLAYLIST.length, undefined);
      this.load(player, this.current);
      player.volume = 0;
    }
    this.ramp(player, VOLUME, TOGGLE_FADE_MS);
    player.play().catch(() => this.awaitGesture());
  }

  private stop(): void {
    this.removeGestureListeners();
    const other = this.players[1 - this.active];
    this.ramp(this.players[this.active], 0, TOGGLE_FADE_MS, () => this.players[this.active].pause());
    this.ramp(other, 0, TOGGLE_FADE_MS, () => other.pause());
  }

  private checkHandover(player: HTMLAudioElement): void {
    if (player !== this.players[this.active]) return;
    if (!Number.isFinite(player.duration)) return;
    if (player.currentTime >= player.duration - CROSSFADE_S) this.handOver(player);
  }

  private handOver(player: HTMLAudioElement): void {
    if (player !== this.players[this.active]) return;
    const next = this.players[1 - this.active];
    this.current = pickNextIndex(PLAYLIST.length, this.current);
    this.load(next, this.current);
    next.volume = 0;
    next.play().catch(() => this.awaitGesture());
    this.ramp(player, 0, CROSSFADE_S * 1000, () => player.pause());
    this.ramp(next, VOLUME, CROSSFADE_S * 1000);
    this.active = 1 - this.active;
  }

  private load(player: HTMLAudioElement, index: number): void {
    player.src = `${import.meta.env.BASE_URL}audio/${PLAYLIST[index]}`;
  }

  private ramp(player: HTMLAudioElement, to: number, durationMs: number, onDone?: () => void): void {
    this.cancelRamp(player);
    const from = player.volume;
    const steps = Math.max(1, Math.round(durationMs / FADE_STEP_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      player.volume = from + (to - from) * (step / steps);
      if (step >= steps) {
        this.cancelRamp(player);
        onDone?.();
      }
    }, FADE_STEP_MS);
    this.ramps.set(player, timer);
  }

  private cancelRamp(player: HTMLAudioElement): void {
    const timer = this.ramps.get(player);
    if (timer === undefined) return;
    window.clearInterval(timer);
    this.ramps.delete(player);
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
