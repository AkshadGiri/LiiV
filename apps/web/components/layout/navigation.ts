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
export const NAVIGATION: {
  title?: string;
  links: { href: string; label: string; icon: LucideIcon }[];
}[] = [
  {
    links: [
      { href: '/overview', label: 'Overview', icon: LayoutGrid },
      { href: '/activity', label: 'Activity', icon: History },
      { href: '/dashboards', label: 'Dashboards', icon: LayoutTemplate },
      { href: '/insights', label: 'Insights', icon: Lightbulb },
    ],
  },
  {
    title: 'Categories',
    links: Object.values(CATEGORIES).map(({ href, label, icon }) => ({ href, label, icon })),
  },
  {
    title: 'Connections',
    links: [
      { href: '/integrations', label: 'Integrations', icon: Cable },
      { href: '/developer', label: 'Developer API', icon: Braces },
    ],
  },
  { links: [{ href: '/settings', label: 'Settings', icon: Settings }] },
];
