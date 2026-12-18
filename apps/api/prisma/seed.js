import { PrismaClient } from '@prisma/client';
import { DEFAULT_SETTINGS } from '@social-platform/shared';

const prisma = new PrismaClient();

async function main() {
  // Seed the admin-editable defaults. Idempotent and safe to re-run: an existing
  // row is left untouched so a re-seed never overwrites an admin's change.
  for (const [key, { value, category }] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.appSetting.upsert({
      where: { key },
      update: {},
      create: { key, value, category },
    });
  }
  const count = await prisma.appSetting.count();
  console.log(`Seed complete. AppSetting rows: ${count}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
