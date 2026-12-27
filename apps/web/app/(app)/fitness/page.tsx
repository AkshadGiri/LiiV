import type { Metadata } from 'next';
import { CategoryView } from '@/features/analytics/category-view';

export const metadata: Metadata = { title: 'Fitness' };

export default function FitnessPage() {
  return <CategoryView category="FITNESS" />;
}
