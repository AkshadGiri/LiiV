import { LayoutGrid, type LucideIcon, Settings } from 'lucide-react';

/** Sections are added here when they exist, so navigation never leads nowhere. */
export const NAVIGATION: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/overview', label: 'Overview', icon: LayoutGrid },
  { href: '/settings', label: 'Settings', icon: Settings },
];
