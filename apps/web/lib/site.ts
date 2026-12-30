export const SOURCE_URL = 'https://github.com/AkshadGiri/LiiV';
export const LEGAL_UPDATED = '30 December 2026';

/** Where the operator of this LiiV can be reached. Server only: read when a page is rendered. */
export function contact(): { label: string; href: string } {
  const email = process.env.CONTACT_EMAIL?.trim();
  return email
    ? { label: email, href: `mailto:${email}` }
    : { label: 'the LiiV issue tracker', href: `${SOURCE_URL}/issues` };
}
