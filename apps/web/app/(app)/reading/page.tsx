import type { Metadata } from 'next';
import { BookList } from '@/features/analytics/book-list';
import { CategoryView } from '@/features/analytics/category-view';

export const metadata: Metadata = { title: 'Reading' };

export default function ReadingPage() {
  return (
    <CategoryView category="READING">
      <BookList />
    </CategoryView>
  );
}
