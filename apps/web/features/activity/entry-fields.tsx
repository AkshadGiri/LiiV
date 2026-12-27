import { instantToWallClock, TYPE_LABELS, WORKOUT_TYPES } from '@liiv/shared';
import { useId, useState } from 'react';
import { SelectField, TextField } from '@/components/ui/field';
import type { EntryType } from './entry-form';

const HOUR = 3_600_000;

export function EntryFields({
  type,
  timezone,
  errors,
  bookTitles,
}: {
  type: EntryType;
  timezone: string;
  errors: Record<string, string>;
  bookTitles: string[];
}) {
  const booksId = useId();
  const [now] = useState(() => Date.now());
  const hoursAgo = (hours: number) => instantToWallClock(new Date(now - hours * HOUR), timezone);
  const field = (name: string) => ({ name, error: errors[name] });
  const duration = (
    <TextField label="Minutes" type="number" min={1} {...field('durationMinutes')} />
  );
  const start = (label: string, hours = 1) => (
    <TextField
      label={label}
      type="datetime-local"
      defaultValue={hoursAgo(hours)}
      {...field('startedAt')}
    />
  );

  switch (type) {
    case 'WORKOUT':
      return (
        <>
          <SelectField label="Workout" {...field('workoutType')}>
            {WORKOUT_TYPES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0).toUpperCase() + value.slice(1)}
              </option>
            ))}
          </SelectField>
          {start('Started')}
          {duration}
          <TextField
            label="Distance in km (optional)"
            type="number"
            min={0}
            step="0.01"
            {...field('distanceKm')}
          />
          <TextField label="Calories (optional)" type="number" min={0} {...field('calories')} />
        </>
      );
    case 'SLEEP':
      return (
        <>
          {start('Fell asleep', 9)}
          <TextField
            label="Woke up"
            type="datetime-local"
            defaultValue={hoursAgo(1)}
            {...field('endedAt')}
          />
          <SelectField label="Quality (optional)" {...field('quality')}>
            <option value="">Not rated</option>
            {['Poor', 'Fair', 'Okay', 'Good', 'Excellent'].map((label, index) => (
              <option key={label} value={index + 1}>
                {index + 1}: {label}
              </option>
            ))}
          </SelectField>
        </>
      );
    case 'READING_SESSION':
      return (
        <>
          <TextField label="Book" list={booksId} autoComplete="off" {...field('bookTitle')} />
          <datalist id={booksId}>
            {bookTitles.map((title) => (
              <option key={title} value={title} />
            ))}
          </datalist>
          <TextField label="Author (optional)" {...field('author')} />
          <TextField label="Pages read" type="number" min={0} {...field('pagesRead')} />
          <TextField
            label="Pages in the book (optional)"
            type="number"
            min={1}
            {...field('totalPages')}
          />
          {start('Started')}
          <TextField
            label="Minutes (optional)"
            type="number"
            min={1}
            {...field('durationMinutes')}
          />
          <label className="flex items-center gap-2 sm:col-span-2">
            <input type="checkbox" name="finished" className="size-4 accent-accent" />I finished
            this book
          </label>
        </>
      );
    default:
      return (
        <>
          <TextField
            label="Title"
            placeholder={TYPE_LABELS[type]}
            autoComplete="off"
            {...field('title')}
          />
          <TextField label="Project (optional)" {...field('project')} />
          {type === 'TASK_COMPLETED' ? (
            start('Completed', 0)
          ) : (
            <>
              {start('Started')}
              {duration}
            </>
          )}
        </>
      );
  }
}
