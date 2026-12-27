import type { Metadata } from 'next';
import { CategoryView } from '@/features/analytics/category-view';

export const metadata: Metadata = { title: 'Sleep' };

export default function SleepPage() {
  return <CategoryView category="SLEEP" />;
}
