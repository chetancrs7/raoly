'use client';

import { useEffect, useId, useState } from 'react';

import {
  FOCUS_SOUND_LABEL,
  FOCUS_SOUNDS,
  focusSoundBlocked,
  playFocusSound,
  resumeFocusSound,
  setFocusSoundPref,
  setFocusSoundVolume,
  stopFocusSound,
  useFocusSoundPref,
} from '@/lib/focus-sound';
import { cn } from '@/lib/utils';

/**
 * docs/design Focus.html's "Ambient sound · Generated in-browser" card: the
 * sound and its volume, remembered on this device. Plays while /focus is
 * open and stops when you leave it. A saved choice may be held back by the
 * browser until the page is clicked (autoplay rules); it starts then.
 */
export function FocusSoundPanel({ className }: { className?: string }) {
  const pref = useFocusSoundPref();
  const volumeId = useId();
  const [blocked, setBlocked] = useState(false);

  // Follow the saved choice; stop on leaving /focus.
  useEffect(() => {
    playFocusSound(pref.sound, pref.volume);
    setBlocked(focusSoundBlocked());
  }, [pref.sound, pref.volume]);
  useEffect(
    () => () => {
      stopFocusSound();
    },
    [],
  );

  // Held back by autoplay rules: start on the first click or key anywhere.
  useEffect(() => {
    if (!blocked) return;
    const go = () => {
      resumeFocusSound();
      setBlocked(false);
    };
    window.addEventListener('pointerdown', go, { once: true });
    window.addEventListener('keydown', go, { once: true });
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }, [blocked]);

  return (
    <section
      aria-label="Ambient sound"
      className={cn(
        'flex flex-col gap-3 rounded-card border border-divider bg-surface/70 p-4',
        className,
      )}
    >
      <div className="flex items-center justify-between text-[13px]">
        <span>Ambient sound</span>
        <span className="text-ink-muted">
          {blocked ? 'Click anywhere to start it' : 'Generated in-browser'}
        </span>
      </div>
      <div role="radiogroup" aria-label="Sound" className="flex flex-wrap gap-2">
        {FOCUS_SOUNDS.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={pref.sound === s}
            onClick={() => {
              setFocusSoundPref({ ...pref, sound: s });
            }}
            className={cn(
              'h-9 rounded-full border px-3.5 text-[13px] transition-colors duration-160',
              pref.sound === s
                ? 'border-ink bg-ink text-canvas'
                : 'border-border-strong text-ink-soft hover:bg-raised hover:text-ink',
            )}
          >
            {FOCUS_SOUND_LABEL[s]}
          </button>
        ))}
      </div>
      <label htmlFor={volumeId} className="flex items-center gap-3 text-xs text-ink-muted">
        Volume
        <input
          id={volumeId}
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(pref.volume * 100)}
          disabled={pref.sound === 'off'}
          onChange={(e) => {
            const volume = Number(e.target.value) / 100;
            setFocusSoundVolume(volume);
            setFocusSoundPref({ ...pref, volume });
          }}
          className="flex-1 accent-ink disabled:opacity-40"
        />
        <span className="w-9 text-right tabular-nums">{Math.round(pref.volume * 100)}%</span>
      </label>
    </section>
  );
}
