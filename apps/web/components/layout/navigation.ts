import { History, LayoutGrid, type LucideIcon, Settings } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

/** Sections are added here when they exist, so navigation never leads nowhere. */
export const NAVIGATION: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/overview', label: 'Overview', icon: LayoutGrid },
  { href: '/activity', label: 'Activity', icon: History },
  ...Object.values(CATEGORIES).map(({ href, label, icon }) => ({ href, label, icon })),
  { href: '/settings', label: 'Settings', icon: Settings },
];
