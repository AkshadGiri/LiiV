import type { Metadata } from 'next';
import { DashboardsContent } from '@/features/dashboards/dashboards-content';

export const metadata: Metadata = { title: 'Dashboards' };

export default function DashboardsPage() {
  return <DashboardsContent />;
}
