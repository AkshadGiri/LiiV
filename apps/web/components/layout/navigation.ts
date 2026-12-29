import {
  Braces,
  Cable,
  History,
  LayoutGrid,
  LayoutTemplate,
  Lightbulb,
  type LucideIcon,
  Settings,
} from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

/** Sections are added here when they exist, so navigation never leads nowhere. */
export const NAVIGATION: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/overview', label: 'Overview', icon: LayoutGrid },
  { href: '/activity', label: 'Activity', icon: History },
  { href: '/dashboards', label: 'Dashboards', icon: LayoutTemplate },
  ...Object.values(CATEGORIES).map(({ href, label, icon }) => ({ href, label, icon })),
  { href: '/insights', label: 'Insights', icon: Lightbulb },
  { href: '/developer', label: 'Developer API', icon: Braces },
  { href: '/integrations', label: 'Integrations', icon: Cable },
  { href: '/settings', label: 'Settings', icon: Settings },
];
