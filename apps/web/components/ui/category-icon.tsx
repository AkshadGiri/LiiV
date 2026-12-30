import type { ActivityCategory } from '@liiv/shared';
import { CATEGORIES } from '@/lib/categories';

/** The icon of a category on a tint of its color. */
export function CategoryIcon({ category }: { category: ActivityCategory }) {
  const { icon: Icon, color } = CATEGORIES[category];
  return (
    <span
      aria-hidden
      className="flex size-7 shrink-0 items-center justify-center rounded-md"
      style={{ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
    >
      <Icon className="size-4" />
    </span>
  );
}
