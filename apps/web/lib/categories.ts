import { type ActivityCategory, CATEGORY_LABELS } from '@liiv/shared';
import { BookOpen, CodeXml, Dumbbell, ListChecks, type LucideIcon, MoonStar } from 'lucide-react';

export interface CategoryMeta {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The same hue identifies a category everywhere. */
  color: string;
}

const meta = (category: ActivityCategory, icon: LucideIcon): CategoryMeta => {
  const slug = category.toLowerCase();
  return { label: CATEGORY_LABELS[category], href: `/${slug}`, icon, color: `var(--${slug})` };
};

export const CATEGORIES: Record<ActivityCategory, CategoryMeta> = {
  CODING: meta('CODING', CodeXml),
  FITNESS: meta('FITNESS', Dumbbell),
  SLEEP: meta('SLEEP', MoonStar),
  READING: meta('READING', BookOpen),
  PRODUCTIVITY: meta('PRODUCTIVITY', ListChecks),
};
