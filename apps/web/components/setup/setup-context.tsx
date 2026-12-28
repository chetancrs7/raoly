'use client';

import { createContext, type ReactNode, use, useMemo, useState } from 'react';

interface SetupState {
  name: string;
  setName: (name: string) => void;
  /** The project being typed, then the one created. */
  project: SetupProject;
  setProject: (project: SetupProject) => void;
}

export interface SetupProject {
  name: string;
  tasks: string[];
  created: boolean;
}

const EMPTY: SetupProject = { name: '', tasks: ['', ''], created: false };

const SetupContext = createContext<SetupState | null>(null);

/** What's been entered so far: the steps write it, the preview on the left draws it. */
export function SetupProvider({ name: initial, children }: { name: string; children: ReactNode }) {
  const [name, setName] = useState(initial);
  const [project, setProject] = useState(EMPTY);
  const value = useMemo(() => ({ name, setName, project, setProject }), [name, project]);
  return <SetupContext value={value}>{children}</SetupContext>;
}

export function useSetup(): SetupState {
  const state = use(SetupContext);
  if (!state) throw new Error('useSetup needs a SetupProvider');
  return state;
}

/** "Maya Rivera" → "Maya". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

/** "Maya Rivera" → "MR". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words.at(0), words.length > 1 ? words.at(-1) : undefined];
  return letters
    .map((w) => (w ? (Array.from(w)[0] ?? '') : ''))
    .join('')
    .toUpperCase();
}

export const filledTasks = (tasks: string[]) => tasks.map((t) => t.trim()).filter(Boolean);
