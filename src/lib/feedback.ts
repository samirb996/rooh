let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Gentle tactile feedback on supported devices (Android) and optional soft wooden-bead click via Web Audio API.
 */
export function triggerCountFeedback(options: {
  hapticEnabled: boolean;
  soundClickEnabled: boolean;
  isMilestone?: boolean;
}): void {
  if (options.hapticEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(options.isMilestone ? [25, 40, 35] : 12);
    } catch {
      // Ignore unsupported vibration errors
    }
  }

  if (options.soundClickEnabled) {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(options.isMilestone ? 587.33 : 390, now);
      osc.frequency.exponentialRampToValueAtTime(options.isMilestone ? 880 : 190, now + (options.isMilestone ? 0.16 : 0.045));

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(options.isMilestone ? 0.12 : 0.06, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (options.isMilestone ? 0.18 : 0.05));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (options.isMilestone ? 0.19 : 0.055));
    } catch {
      // Ignore Web Audio restriction errors
    }
  }
}

