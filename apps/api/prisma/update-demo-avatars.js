// One-off: refresh DEMO account photos to the curated high-res Pexels pool.
// The seed is idempotent (it skips when demo data already exists), so this
// updates the avatars already in the database in place. Safe to re-run.
// Run: node prisma/update-demo-avatars.js   (uses apps/api/.env DATABASE_URL)
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const WOMEN_PHOTOS = [
  16605844, 39002915, 15602469, 19623398, 40815450, 41293353, 41293358, 41293363,
  41312378, 41312384, 6138990,
];
const MEN_PHOTOS = [
  12366973, 12926479, 19332636, 19415226, 20319696, 29153201, 30109427, 4307869, 6338266,
];
const pexels = (id) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800&h=1000&fit=crop`;

async function main() {
  const profiles = await prisma.profile.findMany({
    where: { user: { email: { contains: '@example.test' } } },
    select: { id: true, gender: true, user: { select: { email: true } } },
    orderBy: { user: { email: 'asc' } },
  });
  console.log(`found ${profiles.length} demo profiles`);

  let w = 0;
  let m = 0;
  let updated = 0;
  for (const p of profiles) {
    const female = p.gender === 'female';
    const url = female
      ? pexels(WOMEN_PHOTOS[w++ % WOMEN_PHOTOS.length])
      : pexels(MEN_PHOTOS[m++ % MEN_PHOTOS.length]);
    await prisma.profile.update({ where: { id: p.id }, data: { avatarUrl: url } });
    updated += 1;
  }
  console.log(`updated ${updated} avatars (women pool ${WOMEN_PHOTOS.length}, men pool ${MEN_PHOTOS.length})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
