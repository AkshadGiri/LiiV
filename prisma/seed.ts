import { PrismaClient } from '@prisma/client';

/**
 * Reference data only. Safe to run repeatedly and in production.
 * Simulated demo records are added in the demo-mode phase.
 */
const SOURCES = [
  { id: 'manual', name: 'Manual entry', isSimulated: false },
  { id: 'csv', name: 'CSV import', isSimulated: false },
  { id: 'github', name: 'GitHub', isSimulated: false },
  { id: 'google_calendar', name: 'Google Calendar', isSimulated: false },
  { id: 'demo', name: 'Simulated demo data', isSimulated: true },
];

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const source of SOURCES) {
    await prisma.activitySource.upsert({
      where: { id: source.id },
      update: source,
      create: source,
    });
  }
  console.log(`Seeded ${SOURCES.length} activity sources`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
