'use client';

import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];
const subscribe = () => () => {};

export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  // The stored theme is unknown during server rendering.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <fieldset className="inline-flex rounded-md border bg-surface p-0.5">
      <legend className="sr-only">Theme</legend>
      {THEMES.map(({ value, label }) => (
        <label
          key={value}
          className={cn(
            'cursor-pointer rounded px-3.5 py-1.5 has-focus-visible:outline-2 has-focus-visible:outline-accent',
            mounted && theme === value
              ? 'bg-accent-soft font-medium'
              : 'text-muted hover:text-foreground',
          )}
        >
          <input
            type="radio"
            name="theme"
            value={value}
            className="sr-only"
            checked={mounted && theme === value}
            onChange={() => setTheme(value)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
