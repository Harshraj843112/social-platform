import { PrismaClient } from '@prisma/client';
import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { hashPassword } from '../src/lib/password.js';

const prisma = new PrismaClient();

// Clearly-fictional demo accounts for local development only. Emails use the
// reserved `.test` TLD and obvious placeholder names, so no real person is ever
// represented. The shared demo password is not a secret.
const DEMO_PASSWORD = 'DemoPass123!';
const DEMO_USERS = [
  {
    email: 'demo.customer@example.test',
    displayName: 'Demo Customer',
    role: 'CUSTOMER',
    dateOfBirth: new Date('1996-04-12'),
    verificationStatus: 'UNVERIFIED',
    city: 'Example City',
  },
  {
    email: 'demo.host@example.test',
    displayName: 'Demo Host',
    role: 'HOST',
    dateOfBirth: new Date('1994-09-23'),
    verificationStatus: 'VERIFIED',
    city: 'Example City',
  },
  {
    email: 'demo.admin@example.test',
    displayName: 'Demo Admin',
    role: 'ADMIN',
    dateOfBirth: new Date('1990-01-15'),
    verificationStatus: 'UNVERIFIED',
    city: 'Example City',
  },
];

async function seedSettings() {
  // Idempotent: an existing row is left untouched so a re-seed never overwrites
  // an admin's change.
  for (const [key, { value, category }] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.appSetting.upsert({
      where: { key },
      update: {},
      create: { key, value, category },
    });
  }
  const count = await prisma.appSetting.count();
  console.log(`Settings seeded. AppSetting rows: ${count}`);
}

async function seedDemoUsers() {
  // Idempotent, keyed on email: a re-seed leaves an existing demo user untouched
  // and creates each user with a profile and a zero-balance wallet in one write.
  for (const demo of DEMO_USERS) {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    await prisma.user.upsert({
      where: { email: demo.email },
      update: {},
      create: {
        email: demo.email,
        passwordHash,
        role: demo.role,
        dateOfBirth: demo.dateOfBirth,
        displayName: demo.displayName,
        profile: {
          create: {
            verificationStatus: demo.verificationStatus,
            city: demo.city,
            languages: [],
            interests: [],
          },
        },
        wallet: {
          create: {}, // zero balances via schema defaults
        },
      },
    });
  }
  const count = await prisma.user.count();
  console.log(`Demo users seeded. User rows: ${count}`);
}

async function main() {
  await seedSettings();
  await seedDemoUsers();
  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
