import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

export const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
export const url = { search: '' };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/overview',
  useSearchParams: () => new URLSearchParams(url.search),
}));

// jsdom has no layout, which charts need to measure themselves.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

afterEach(() => {
  cleanup();
  url.search = '';
  vi.clearAllMocks();
});
