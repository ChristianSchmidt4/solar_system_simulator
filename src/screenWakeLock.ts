let sentinel: WakeLockSentinel | null = null;
let wanted = false;

async function acquire(): Promise<void> {
  if (!('wakeLock' in navigator) || sentinel !== null || document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    sentinel = lock;
    lock.addEventListener('release', () => {
      if (sentinel === lock) sentinel = null;
    });
  } catch {
    sentinel = null;
  }
}

/** Hält den Bildschirm wach, solange die Seite sichtbar ist. Ein Lock endet beim Verlassen der Seite und wird dann neu angefordert. */
export function keepScreenAwake(): void {
  if (wanted) return;
  wanted = true;
  void acquire();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void acquire();
  });
  const onInteraction = (): void => {
    void acquire();
  };
  window.addEventListener('pointerdown', onInteraction, { passive: true });
  window.addEventListener('keydown', onInteraction);
}
