import type { Metadata } from 'next';
import { CategoryView } from '@/features/analytics/category-view';

export const metadata: Metadata = { title: 'Coding' };

export default function CodingPage() {
  return <CategoryView category="CODING" />;
}
