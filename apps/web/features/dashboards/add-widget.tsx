'use client';

import {
  ACTIVITY_CATEGORIES,
  activityCategorySchema,
  CATEGORY_STATS,
  type Widget,
  widgetSchema,
  type WidgetType,
} from '@liiv/shared';
import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { CATEGORIES } from '@/lib/categories';
import { STATS } from '@/lib/stats';

const TYPES: { value: WidgetType; label: string }[] = [
  { value: 'stat', label: 'Single number' },
  { value: 'trend', label: 'Trend over time' },
  { value: 'breakdown', label: 'Breakdown' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'findings', label: 'Findings' },
];
const ALL = 'all';

export function AddWidget({ onAdd }: { onAdd: (widget: Widget) => void }) {
  const [type, setType] = useState<WidgetType>('stat');
  const [category, setCategory] = useState<string>('CODING');
  const selected = activityCategorySchema.safeParse(category).data ?? null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const stat = new FormData(event.currentTarget).get('stat');
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    // Fields that a type does not have are dropped by the schema.
    onAdd(widgetSchema.parse({ id, type, category: selected, stat }));
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Add a widget"
      className="flex flex-wrap items-end gap-3 rounded-lg border border-dashed p-4 [&>div]:min-w-40 [&>div]:flex-1"
    >
      <SelectField
        label="Widget"
        value={type}
        onChange={(event) => {
          setType(event.target.value as WidgetType);
          // Only the calendar can count every category.
          if (category === ALL) setCategory('CODING');
        }}
      >
        {TYPES.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      {type !== 'findings' && (
        <SelectField
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {type === 'calendar' && <option value={ALL}>All categories</option>}
          {ACTIVITY_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {CATEGORIES[value].label}
            </option>
          ))}
        </SelectField>
      )}
      {type === 'stat' && selected && (
        <SelectField key={selected} label="Number" name="stat">
          {CATEGORY_STATS[selected].map((key) => (
            <option key={key} value={key}>
              {STATS[key].label}
            </option>
          ))}
        </SelectField>
      )}
      <Button type="submit" variant="secondary">
        <Plus aria-hidden /> Add widget
      </Button>
    </form>
  );
}
