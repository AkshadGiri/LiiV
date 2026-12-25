import { redirect } from 'next/navigation';

/** The marketing page arrives in a later phase; the app decides between sign-in and overview. */
export default function Home() {
  redirect('/overview');
}
