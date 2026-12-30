import { StartDemo } from './start-demo';

export function DemoButton() {
  return (
    <div className="mt-6 border-t pt-6">
      <StartDemo className="w-full">Explore a demo</StartDemo>
      <p className="mt-2 text-center text-xs text-muted">Simulated data, no account needed.</p>
    </div>
  );
}
