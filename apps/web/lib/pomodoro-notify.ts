'use client';

/**
 * Pomodoro transitions: a short chime made with Web Audio (no audio file to
 * ship, works offline) and a system notification when the tab isn't visible.
 */

type AudioContextCtor = typeof AudioContext;

/**
 * Three sine notes, 150ms apart. Rising when focus ends (time for a break),
 * falling when the break ends (back to work).
 */
export function playChime(kind: 'work-end' | 'break-end'): void {
  if (typeof window === 'undefined') return;
  // Older Safari only has the prefixed constructor.
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctx = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctx) return;

  let ctx: AudioContext;
  try {
    ctx = new Ctx();
  } catch {
    return; // Audio unavailable (no output device, blocked).
  }
  const notes = kind === 'work-end' ? [660, 880, 1046.5] : [784, 659.25, 523.25];
  const now = ctx.currentTime;
  notes.forEach((freq, i) => {
    const t = now + i * 0.15;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  });
  setTimeout(() => void ctx.close(), 1500);
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** Ask once (only while the browser says "default"); never throws. */
export async function requestNotificationPermission(): Promise<NotificationPermission | null> {
  if (!notificationsSupported()) return null;
  try {
    if (Notification.permission === 'default') return await Notification.requestPermission();
    return Notification.permission;
  } catch {
    return null;
  }
}

/**
 * A system notification, only when the tab is hidden: someone looking at the
 * page hears the chime and sees the toast. Silent, since the chime plays.
 */
export function notify(title: string, body: string): void {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  try {
    new Notification(title, { body, silent: true, tag: 'raoly-pomodoro' });
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}
