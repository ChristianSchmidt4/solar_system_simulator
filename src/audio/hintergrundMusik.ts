import { MUSIC_TRACKS, pickNextTrack } from '../simulation/musicPlaylist';

const VOLUME = 0.35;
const CROSSFADE_SECONDS = 6;
const TOGGLE_FADE_MS = 800;
const FADE_STEP_MS = 100;

/** Zwei Kanäle, damit sich zwei Titel überblenden lassen. Der Browser verlangt eine Nutzeraktion vor dem Abspielen. */
export class BackgroundMusic {
  private readonly players: [HTMLAudioElement, HTMLAudioElement];
  private readonly fades = new Map<HTMLAudioElement, number>();
  private active = 0;
  private current: number | null = null;
  private enabled = false;
  private crossfading = false;

  constructor() {
    this.players = [new Audio(), new Audio()];
    for (const player of this.players) {
      player.preload = 'none';
      player.addEventListener('timeupdate', () => this.onProgress(player));
      player.addEventListener('ended', () => this.onProgress(player));
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) this.start();
    else this.stop();
  }

  private start(): void {
    const player = this.players[this.active];
    if (!player.src) {
      this.current = pickNextTrack(MUSIC_TRACKS.length, this.current);
      player.src = this.trackUrl(this.current);
    }
    player.volume = 0;
    this.fade(player, VOLUME, TOGGLE_FADE_MS);
    player.play().catch(() => this.awaitGesture());
  }

  private stop(): void {
    this.crossfading = false;
    this.removeGestureListeners();
    const player = this.players[this.active];
    for (const el of this.players) this.stopFade(el);
    this.fade(player, 0, TOGGLE_FADE_MS, () => player.pause());
    this.players[1 - this.active].pause();
  }

  private onProgress(player: HTMLAudioElement): void {
    if (!this.enabled || this.crossfading || player !== this.players[this.active]) return;
    const remaining = player.duration - player.currentTime;
    if (player.ended || (Number.isFinite(remaining) && remaining <= CROSSFADE_SECONDS)) this.crossfade();
  }

  private crossfade(): void {
    this.crossfading = true;
    const outgoing = this.players[this.active];
    this.active = 1 - this.active;
    const incoming = this.players[this.active];
    this.current = pickNextTrack(MUSIC_TRACKS.length, this.current);
    incoming.src = this.trackUrl(this.current);
    incoming.volume = 0;
    this.fade(outgoing, 0, CROSSFADE_SECONDS * 1000, () => outgoing.pause());
    this.fade(incoming, VOLUME, CROSSFADE_SECONDS * 1000, () => {
      this.crossfading = false;
    });
    incoming.play().catch(() => this.awaitGesture());
  }

  private fade(el: HTMLAudioElement, to: number, durationMs: number, onDone?: () => void): void {
    this.stopFade(el);
    const from = el.volume;
    const steps = Math.max(1, Math.round(durationMs / FADE_STEP_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      el.volume = from + (to - from) * (step / steps);
      if (step >= steps) {
        this.stopFade(el);
        onDone?.();
      }
    }, FADE_STEP_MS);
    this.fades.set(el, timer);
  }

  private stopFade(el: HTMLAudioElement): void {
    const timer = this.fades.get(el);
    if (timer === undefined) return;
    window.clearInterval(timer);
    this.fades.delete(el);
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

  private trackUrl(index: number): string {
    return MUSIC_TRACKS[index].url;
  }
}
