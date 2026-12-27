// Demo-data seed — populates a DEMO/showcase environment with clearly-fictional
// accounts so the app does not look empty in a client walkthrough. NOT for
// production end-users: every account uses the reserved `.test` TLD and an
// obvious `seed.*` prefix, so no real person is represented and these are never
// passed off as genuine users. The shared demo password is not a secret.
//
// What it creates (all money kept CONSISTENT with the append-only ledger, so the
// wallet cached totals equal the sum of ledger entries per bucket, exactly as the
// real app maintains them):
//   - N hosts   (discoverable, verified, with photos, rates, languages, bios)
//   - M customers (some funded via RECHARGE)
//   - paid calls (SETTLED) + virtual gifts  -> customer PURCHASED debits +
//     host EARNINGS credits, split at the platform commission
//   - a few withdrawals, conversations + messages, likes/mutual matches,
//     notifications
//
// Idempotent-by-guard: if the first demo host already exists the script makes no
// changes and just reprints the login credentials. Re-seeding from scratch means
// resetting the database (demo users carry money history and are never
// hard-deleted, by schema design).
//
// Run:  node --env-file=.env prisma/demo-seed.js        (against the live DB)
//       HOSTS=55 CUSTOMERS=25 node --env-file=.env prisma/demo-seed.js

import { PrismaClient } from '@prisma/client';
import { GIFT_CATALOG } from '@social-platform/shared';
import { hashPassword } from '../src/lib/password.js';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'DemoPass123!';
const COMMISSION = 30; // platform commission percent (matches DEFAULT_SETTINGS)
const FREE_TRIAL = 15; // free-trial seconds snapshot
const HOST_COUNT = Number(process.env.HOSTS) || 55;
const CUSTOMER_COUNT = Number(process.env.CUSTOMERS) || 25;
const GUARD_EMAIL = 'seed.host.001@example.test';

// ---- fictional content pools -------------------------------------------------
const FEMALE_NAMES = [
  'Aanya', 'Isha', 'Priya', 'Riya', 'Sneha', 'Pooja', 'Ananya', 'Kavya', 'Diya', 'Meera',
  'Nisha', 'Simran', 'Tanya', 'Shruti', 'Aditi', 'Nidhi', 'Ritika', 'Sakshi', 'Divya', 'Payal',
  'Neha', 'Kritika', 'Anjali', 'Swati', 'Ishita', 'Mahi', 'Rhea', 'Trisha', 'Sana', 'Zoya',
  'Naina', 'Bhavya', 'Garima', 'Lavanya', 'Myra', 'Saanvi', 'Vani', 'Ira', 'Kiara', 'Avni',
];
const MALE_NAMES = [
  'Aarav', 'Vivaan', 'Arjun', 'Rohan', 'Kabir', 'Ayaan', 'Rahul', 'Karan', 'Dev', 'Yash',
  'Aditya', 'Nikhil', 'Siddharth', 'Varun', 'Harsh', 'Ishaan', 'Manav', 'Raj', 'Sahil', 'Tarun',
];
const SURNAMES = [
  'Sharma', 'Verma', 'Gupta', 'Singh', 'Mehta', 'Nair', 'Reddy', 'Iyer', 'Kapoor', 'Malhotra',
  'Chauhan', 'Joshi', 'Desai', 'Bose', 'Patel', 'Rao', 'Khanna', 'Bhatt', 'Menon', 'Das',
];
const CITIES = [
  'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Jaipur',
  'Ahmedabad', 'Lucknow', 'Chandigarh', 'Indore', 'Kochi', 'Surat', 'Nagpur',
];
const LANGUAGES = ['Hindi', 'English', 'Punjabi', 'Marathi', 'Tamil', 'Telugu', 'Bengali', 'Gujarati', 'Kannada'];
const INTERESTS = [
  'Music', 'Travel', 'Cooking', 'Movies', 'Fitness', 'Reading', 'Dancing', 'Gaming',
  'Photography', 'Fashion', 'Yoga', 'Singing', 'Art', 'Cricket', 'Foodie', 'Pets',
];
const FEMALE_BIOS = [
  'Here to listen and share a few laughs 💬',
  'Let’s talk about music, movies and everything in between 🎶',
  'Good vibes only ✨ Love meeting new people',
  'Your friendly late-night conversation partner ☕',
  'Dancer, dreamer and a great listener 💃',
  'Tell me about your day — I actually care 🌸',
  'Coffee, conversations and cozy calls ☕️',
  'Positive energy and honest chats, always 🌼',
];
const MALE_BIOS = [
  'Up for a genuine conversation anytime 🤝',
  'Fitness, cricket and good talks 🏏',
  'Ask me anything — I keep it real 😎',
  'Here to make your day a little better ☀️',
  'Music lover and a patient listener 🎧',
  'Let’s swap travel stories ✈️',
];

// ---- small deterministic-ish random helpers ----------------------------------
let _seed = 42;
function rnd() { _seed = (_seed * 1103515245 + 12345) & 0x7fffffff; return _seed / 0x7fffffff; }
function randInt(min, max) { return Math.floor(rnd() * (max - min + 1)) + min; }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function pickSome(arr, n) {
  const copy = [...arr];
  const out = [];
  for (let i = 0; i < n && copy.length; i += 1) out.push(copy.splice(randInt(0, copy.length - 1), 1)[0]);
  return out;
}
function daysAgo(d, extraMs = 0) { return new Date(Date.now() - d * 86400000 - extraMs); }
function dobForAge(age) { return new Date(new Date().getFullYear() - age, randInt(0, 11), randInt(1, 28)); }

// Curated, high-resolution (800x1000) young Indian portraits from Pexels (free
// licence), hand-picked for a modern, attractive look — no low-res thumbnails,
// no elderly/documentary shots. DEMO accounts only; swap for a licensed pack for
// production. Each id is verified to return a valid image.
const WOMEN_PHOTOS = [
  16605844, 39002915, 15602469, 19623398, 40815450, 41293353, 41293358, 41293363,
  41312378, 41312384, 6138990,
];
const MEN_PHOTOS = [
  12366973, 12926479, 19332636, 19415226, 20319696, 29153201, 30109427, 4307869, 6338266,
];
const pexels = (id) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800&h=1000&fit=crop`;

function buildDefs() {
  const hosts = [];
  const customers = [];
  let womenPhoto = 0;
  let menPhoto = 0;
  const photoFor = (female) =>
    female
      ? pexels(WOMEN_PHOTOS[womenPhoto++ % WOMEN_PHOTOS.length])
      : pexels(MEN_PHOTOS[menPhoto++ % MEN_PHOTOS.length]);
  for (let i = 1; i <= HOST_COUNT; i += 1) {
    const female = rnd() < 0.7;
    const first = female ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
    hosts.push({
      email: `seed.host.${String(i).padStart(3, '0')}@example.test`,
      displayName: `${first} ${pick(SURNAMES)}`,
      role: 'HOST',
      gender: female ? 'female' : 'male',
      dateOfBirth: dobForAge(randInt(20, 34)),
      city: pick(CITIES),
      languages: pickSome(LANGUAGES, randInt(2, 4)),
      interests: pickSome(INTERESTS, randInt(3, 5)),
      bio: female ? pick(FEMALE_BIOS) : pick(MALE_BIOS),
      avatarUrl: photoFor(female),
      verificationStatus: 'VERIFIED',
      discoverable: true,
      isAvailable: rnd() < 0.75,
      // ~75% recently online so the discovery grid shows green "online" dots
      lastSeenAt: rnd() < 0.75 ? daysAgo(0, randInt(5, 240) * 1000) : daysAgo(0, randInt(2, 36) * 3600000),
      audioRatePerMinuteMinor: randInt(8, 25) * 100, // ₹8–25 / min
      videoRatePerMinuteMinor: randInt(15, 50) * 100, // ₹15–50 / min
    });
  }
  for (let i = 1; i <= CUSTOMER_COUNT; i += 1) {
    const female = rnd() < 0.3;
    const first = female ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
    customers.push({
      email: `seed.customer.${String(i).padStart(3, '0')}@example.test`,
      displayName: `${first} ${pick(SURNAMES)}`,
      role: 'CUSTOMER',
      gender: female ? 'female' : 'male',
      dateOfBirth: dobForAge(randInt(21, 40)),
      city: pick(CITIES),
      languages: pickSome(LANGUAGES, randInt(1, 3)),
      interests: pickSome(INTERESTS, randInt(2, 4)),
      bio: null,
      avatarUrl: photoFor(female),
      verificationStatus: 'UNVERIFIED',
      discoverable: false, // customers browse; they are not listed in discovery
      isAvailable: false,
      lastSeenAt: daysAgo(0, randInt(1, 72) * 3600000),
      audioRatePerMinuteMinor: null,
      videoRatePerMinuteMinor: null,
    });
  }
  return { hosts, customers };
}

// Per-user ledger builder keeping a running balance per bucket, so wallet totals
// equal the ledger exactly (the invariant the real app enforces).
function makeLedger(userId) {
  const running = { PURCHASED: 0, PROMO: 0, EARNINGS: 0 };
  const rows = [];
  let seq = 0;
  return {
    add({ bucket, type, amount, refType, refId, note, createdAt }) {
      running[bucket] += amount;
      seq += 1;
      rows.push({
        userId,
        bucket,
        type,
        amountMinor: BigInt(amount),
        balanceAfterMinor: BigInt(running[bucket]),
        idempotencyKey: `demo-${userId}-${seq}`,
        refType: refType ?? null,
        refId: refId ?? null,
        note: note ?? null,
        createdAt,
      });
    },
    balances: running,
    rows,
  };
}

async function main() {
  if (await prisma.user.findUnique({ where: { email: GUARD_EMAIL } })) {
    console.log('Demo data already present (guard host exists) — no changes made.');
    printCredentials();
    return;
  }

  const { hosts, customers } = buildDefs();
  const passwordHash = await hashPassword(DEMO_PASSWORD); // hash once, reuse

  // 1) create users (+ profile + zero wallet)
  console.log(`Creating ${hosts.length} hosts + ${customers.length} customers…`);
  const idByEmail = {};
  for (const u of [...hosts, ...customers]) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        passwordHash,
        role: u.role,
        dateOfBirth: u.dateOfBirth,
        displayName: u.displayName,
        lastSeenAt: u.lastSeenAt,
        createdAt: daysAgo(randInt(1, 45)),
        profile: {
          create: {
            bio: u.bio,
            gender: u.gender,
            city: u.city,
            languages: u.languages,
            interests: u.interests,
            avatarUrl: u.avatarUrl,
            verificationStatus: u.verificationStatus,
            isAvailable: u.isAvailable,
            discoverable: u.discoverable,
            audioRatePerMinuteMinor: u.audioRatePerMinuteMinor,
            videoRatePerMinuteMinor: u.videoRatePerMinuteMinor,
          },
        },
        wallet: { create: {} },
      },
      select: { id: true, email: true },
    });
    idByEmail[u.email] = created.id;
  }

  const hostIds = hosts.map((h) => idByEmail[h.email]);
  const hostByEmail = Object.fromEntries(hosts.map((h) => [idByEmail[h.email], h]));

  // 2) activity + money. Host earnings are queued and written after, in order.
  const hostLedgers = Object.fromEntries(hostIds.map((id) => [id, makeLedger(id)]));
  const hostEarnTotal = Object.fromEntries(hostIds.map((id) => [id, 0]));
  const callRows = [];
  const giftRows = [];
  const convoPairs = new Set();
  const conversations = [];
  const likeRows = [];
  const notifRows = [];

  const fundedCount = Math.ceil(customers.length * 0.75);
  for (let ci = 0; ci < customers.length; ci += 1) {
    const custId = idByEmail[customers[ci].email];
    const funded = ci < fundedCount;
    const custLedger = makeLedger(custId);
    let t = daysAgo(randInt(20, 40));
    const step = () => { t = new Date(t.getTime() + randInt(2, 60) * 3600000); return t; };

    if (funded) {
      const recharge = pick([50000, 100000, 100000, 200000, 500000]); // ₹500–₹5000
      custLedger.add({ bucket: 'PURCHASED', type: 'RECHARGE', amount: recharge, refType: 'recharge', note: 'Demo recharge', createdAt: step() });

      // a few paid calls
      const nCalls = randInt(1, 4);
      for (let k = 0; k < nCalls; k += 1) {
        const host = pick(hostIds);
        const hdef = hostByEmail[host];
        const video = rnd() < 0.45;
        const pricePerMin = video ? hdef.videoRatePerMinuteMinor : hdef.audioRatePerMinuteMinor;
        const durationSec = randInt(90, 540);
        const cost = Math.round((pricePerMin * durationSec) / 60);
        if (custLedger.balances.PURCHASED - cost < 0) continue;
        const when = step();
        const hostShare = cost - Math.round((cost * COMMISSION) / 100);
        const call = await prisma.call.create({
          data: {
            callerId: custId,
            calleeId: host,
            type: video ? 'VIDEO' : 'AUDIO',
            status: 'SETTLED',
            pricePerMinuteMinor: BigInt(pricePerMin),
            commissionPercent: COMMISSION,
            freeTrialSeconds: FREE_TRIAL,
            billedSeconds: Math.max(0, durationSec - FREE_TRIAL),
            chargedMinor: BigInt(cost),
            livekitRoom: `demo-room-${custId.slice(-6)}-${k}`,
            consentAt: when,
            connectedAt: when,
            endedAt: new Date(when.getTime() + durationSec * 1000),
            endReason: 'HUNG_UP',
            createdAt: when,
          },
          select: { id: true },
        });
        custLedger.add({ bucket: 'PURCHASED', type: 'CALL_CHARGE', amount: -cost, refType: 'call', refId: call.id, note: `${video ? 'Video' : 'Audio'} call`, createdAt: when });
        hostLedgers[host].add({ bucket: 'EARNINGS', type: 'CALL_EARNING', amount: hostShare, refType: 'call', refId: call.id, note: 'Call earning', createdAt: when });
        hostEarnTotal[host] += hostShare;
      }

      // a few gifts
      const nGifts = randInt(0, 3);
      for (let g = 0; g < nGifts; g += 1) {
        const host = pick(hostIds);
        const gift = pick(GIFT_CATALOG);
        const cost = gift.priceMinor;
        if (custLedger.balances.PURCHASED - cost < 0) continue;
        const when = step();
        const hostShare = cost - Math.round((cost * COMMISSION) / 100);
        const tx = await prisma.giftTransaction.create({
          data: {
            senderId: custId,
            recipientId: host,
            giftCode: gift.code,
            giftName: gift.name,
            priceMinor: BigInt(cost),
            hostEarningMinor: BigInt(hostShare),
            commissionPercent: COMMISSION,
            createdAt: when,
          },
          select: { id: true },
        });
        custLedger.add({ bucket: 'PURCHASED', type: 'GIFT_SENT', amount: -cost, refType: 'gift', refId: tx.id, note: `Sent ${gift.name}`, createdAt: when });
        hostLedgers[host].add({ bucket: 'EARNINGS', type: 'GIFT_RECEIVED', amount: hostShare, refType: 'gift', refId: tx.id, note: `Received ${gift.name}`, createdAt: when });
        hostEarnTotal[host] += hostShare;
        notifRows.push({ userId: host, type: 'GIFT_RECEIVED', title: 'You received a gift', body: `${gift.emoji} ${gift.name}`, createdAt: when });
      }
    }

    // write this customer's ledger + wallet cached totals
    if (custLedger.rows.length) {
      await prisma.ledgerEntry.createMany({ data: custLedger.rows });
      await prisma.wallet.update({ where: { userId: custId }, data: { purchasedMinor: BigInt(custLedger.balances.PURCHASED) } });
    }

    // likes toward a few hosts (some mutual -> matches); conversations with 1–2
    for (const host of pickSome(hostIds, randInt(2, 5))) {
      likeRows.push({ likerId: custId, likedId: host, createdAt: step() });
      if (rnd() < 0.4) likeRows.push({ likerId: host, likedId: custId, createdAt: step() }); // mutual match
    }
    for (const host of pickSome(hostIds, randInt(0, 2))) {
      const [a, b] = custId < host ? [custId, host] : [host, custId];
      const key = `${a}|${b}`;
      if (convoPairs.has(key)) continue;
      convoPairs.add(key);
      conversations.push({ custId, host, a, b });
    }
  }

  // 3) write host earnings ledgers + wallet; a few withdrawals
  for (const host of hostIds) {
    const L = hostLedgers[host];
    if (!L.rows.length) continue;
    // ~1 in 4 hosts with decent earnings requests a withdrawal (reserve = PAYOUT debit)
    if (hostEarnTotal[host] > 50000 && rnd() < 0.35) {
      const amt = Math.round(hostEarnTotal[host] * (rnd() < 0.5 ? 0.3 : 0.5) / 100) * 100;
      if (amt > 0 && L.balances.EARNINGS - amt >= 0) {
        const paid = rnd() < 0.5;
        const when = daysAgo(randInt(1, 10));
        const wd = await prisma.withdrawal.create({
          data: { hostId: host, amountMinor: BigInt(amt), status: paid ? 'PAID' : 'PENDING', note: 'UPI', payoutRef: paid ? `DEMO-UTR-${randInt(100000, 999999)}` : null, decidedAt: paid ? when : null, createdAt: when },
          select: { id: true },
        });
        L.add({ bucket: 'EARNINGS', type: 'PAYOUT', amount: -amt, refType: 'payout', refId: wd.id, note: paid ? 'Payout paid' : 'Payout requested', createdAt: when });
      }
    }
    await prisma.ledgerEntry.createMany({ data: L.rows });
    await prisma.wallet.update({ where: { userId: host }, data: { earningsMinor: BigInt(L.balances.EARNINGS) } });
    notifRows.push({ userId: host, type: 'SYSTEM', title: 'Welcome to the platform', body: 'Your profile is live and discoverable.', createdAt: daysAgo(randInt(10, 40)) });
  }

  // 4) conversations + messages
  const CUST_LINES = ['Hi there! 👋', 'How are you?', 'Loved talking to you earlier', 'Free for a call tonight?', 'That was fun 😄'];
  const HOST_LINES = ['Hey! Thanks for reaching out 😊', 'I’m good, how about you?', 'Sure, I’m available this evening', 'Haha yes it was! 💫', 'Talk soon! 🌸'];
  for (const c of conversations) {
    let last = daysAgo(randInt(1, 15));
    const convo = await prisma.conversation.create({
      data: { userAId: c.a, userBId: c.b, createdAt: last, lastMessageAt: last },
      select: { id: true },
    });
    const n = randInt(2, 6);
    const msgs = [];
    for (let m = 0; m < n; m += 1) {
      last = new Date(last.getTime() + randInt(1, 180) * 60000);
      const fromCust = m % 2 === 0;
      msgs.push({
        conversationId: convo.id,
        senderId: fromCust ? c.custId : c.host,
        body: fromCust ? pick(CUST_LINES) : pick(HOST_LINES),
        // leave the latest incoming message unread so the inbox shows a badge
        readAt: m === n - 1 ? null : new Date(last.getTime() + 60000),
        createdAt: last,
      });
    }
    await prisma.message.createMany({ data: msgs });
    await prisma.conversation.update({ where: { id: convo.id }, data: { lastMessageAt: last } });
  }

  // 5) bulk-insert likes + notifications (dedupe likes on the unique pair)
  const seenLike = new Set();
  const likes = likeRows.filter((l) => {
    const k = `${l.likerId}|${l.likedId}`;
    if (l.likerId === l.likedId || seenLike.has(k)) return false;
    seenLike.add(k);
    return true;
  });
  if (likes.length) await prisma.like.createMany({ data: likes, skipDuplicates: true });
  if (notifRows.length) await prisma.notification.createMany({ data: notifRows });

  // summary
  const counts = {
    users: await prisma.user.count(),
    hosts: await prisma.profile.count({ where: { verificationStatus: 'VERIFIED', discoverable: true } }),
    calls: await prisma.call.count(),
    gifts: await prisma.giftTransaction.count(),
    conversations: await prisma.conversation.count(),
    messages: await prisma.message.count(),
    likes: await prisma.like.count(),
    withdrawals: await prisma.withdrawal.count(),
    notifications: await prisma.notification.count(),
    ledgerEntries: await prisma.ledgerEntry.count(),
  };
  console.log('Demo data created. Table counts:');
  console.log(counts);
  printCredentials();
}

function printCredentials() {
  console.log('\n--- Demo login credentials (all share one password) ---');
  console.log(`Password for every account: ${DEMO_PASSWORD}`);
  console.log('Original demo accounts:');
  console.log('  Customer : demo.customer@example.test');
  console.log('  Host     : demo.host@example.test');
  console.log('  Admin    : demo.admin@example.test');
  console.log('Seeded demo accounts (examples):');
  console.log('  Customer : seed.customer.001@example.test  (…002, …003, …)');
  console.log('  Host     : seed.host.001@example.test       (…002, …003, …)');
}

main()
  .catch((err) => { console.error('Demo seed failed:', err); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
