import type { Metadata } from 'next';
import { DeveloperContent } from '@/features/developer/developer-content';

export const metadata: Metadata = { title: 'Developer API' };

export default function DeveloperPage() {
  return <DeveloperContent />;
}
