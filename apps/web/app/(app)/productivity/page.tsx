import type { Metadata } from 'next';
import { CategoryView } from '@/features/analytics/category-view';

export const metadata: Metadata = { title: 'Productivity' };

export default function ProductivityPage() {
  return <CategoryView category="PRODUCTIVITY" />;
}
