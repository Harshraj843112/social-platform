# Market Research — paid social-discovery & calling (India)

> Written for: the founder, as a grounding brief for pricing, commission and
> compliance decisions. Compiled 2026-12-23 from public web sources. **Source
> quality is mixed** — company figures (FRND press release) are reasonably solid;
> competitor pricing/earnings and market-size numbers are largely third-party
> agency/vendor blogs that often conflict. Every number below is cited; treat the
> flagged ones as *directional only* and verify against a primary source before
> betting money on it.

## 1. The category

Paid 1:1 social audio/video + virtual gifting, aimed mainly at India's tier‑2/3
"Bharat" audience. Text and group audio are usually free; **1:1 audio and video
calls and gifts are paid**, funded by prepaid virtual coins. Verified hosts earn
a share; the platform keeps a commission. This is exactly the model
`social-platform` implements.

Direct comparables: **FRND** (India, voice-first social), **Chamet** (global live
video chat), Josh/DreamCall and similar.

## 2. Market size (directional — figures conflict)

- **India dating-apps market:** roughly **$0.3–0.8 billion in 2025**, growing
  ~11–12%/yr to ~$1.9 B by 2034. Two reports broadly agree on the low-single-
  -billion scale. ([thereportcubes](https://www.thereportcubes.com/report-store/dating-apps-market-india), [cognitivemarketresearch](https://www.cognitivemarketresearch.com/dating-apps-market-report))
- **India live streaming:** fast growth (~33% CAGR 2026→2033 per one outlook),
  audio named the fastest-growing segment — but base-year numbers differ by
  orders of magnitude across reports, so **treat as directional only**.
  ([grandviewresearch](https://www.grandviewresearch.com/horizon/outlook/live-streaming-market/india), [marketresearchfuture](https://www.marketresearchfuture.com/reports/india-live-streaming-market-44252))
- **Social audio penetration** in India is low (~8% cited, vs ~52% in North
  America) against 800M+ internet users — framed as headroom, not current size.
  ([dataintelo](https://dataintelo.com/report/social-audio-market))
- **Bharat tier‑2/3 specific sizing:** no reliable public breakdown found. The
  grounded takeaway is simply that the paying audience skews to smaller towns
  (see FRND below), not a hard number.

**Takeaway:** the opportunity is real and growing, but public sizing is noisy.
FRND's own revenue trajectory (next section) is the most trustworthy signal of
monetization potential.

## 3. Key player — FRND (best-sourced, India)

From FRND / Interact Group's **FY26 press release** (year ended March 2026):

- **Revenue ≈ ₹367 crore** in FY26, up ~88% from ~₹195 cr in FY25.
- **Net profit ≈ ₹19.3 cr**, up ~10× from ~₹2 cr (not yet in regulatory filings).
- **~4.5 million monthly active users**, ~30 min/day average (the app's own page
  separately cites ~3M MAU as of Aug 2026 — the two figures conflict).
- **₹136 cr paid out to creators** in FY26 (+72% YoY); **marketing ₹153 cr** (up
  from ₹84 cr).
- Overseas (US/MENA) ≈ **7.2%** of revenue; core audience in smaller towns.
- Earlier: **15M+ installs, ~200k monthly paying users** as of May 2023.

Monetization: basic text/group audio free; **1:1 audio/video is paid** via coins;
audio interactions use **gifts tied to time** (e.g. a virtual rose per minute).

Sources: [Indian Television](https://indiantelevision.com/itv-news/frnd-nearly-doubles-fy26-revenue-to-rs-367-crore-net-profit-jumps-10-fold/), [StartupCrunch](https://startupcrunch.in/frnds-revenue-nearly-doubles-to-%E2%82%B9367-crore-in-fy26-as-profit-rises-almost-10x/), [IndiaQuotient (PMF story)](https://medium.com/@IndiaQuotient/solving-bharats-dating-problem-the-product-market-fit-pmf-journey-of-frnd-3f65607fba2a), [Indian Startup Times deep dive](https://www.indianstartuptimes.com/startup-deep-dive/frnd-deep-dive/), [frnd.app](https://frnd.app/).

**Key ratio for us:** creator payout ₹136 cr on ₹367 cr revenue ≈ **~37% to
creators**, i.e. the platform/other costs keep the rest. This brackets a
plausible **commission in the 30–40% range** — our default is **30%**
(`commission.platformPercent`), which is creator-friendly vs this benchmark.

## 4. Competitor pricing & host economics — Chamet (third-party, unofficial)

No official Chamet pricing page was found; the following are agency/guide blogs
and **conflict with each other** — verify before relying:

- **Currency:** viewers buy **Diamonds** → hosts receive **Beans**. One guide
  cites **16,670 Diamonds ≈ 10,000 Beans**, framed as a ~**40% platform cut /
  60% host** split. **10,000 Beans ≈ $1** (≈ ₹72 to an Indian host in one guide).
  ([BitTopup earning guide](https://bittopup.com/article/Chamet-Beans-to-Cash-Complete-Host-Earning-Guide-2025), [BitTopup app guide](https://bittopup.com/article/Chamet-App-How-It-Works-5-Key-Features-Explained))
- **Per-minute call rate:** **hosts set their own rate**; most-cited range
  **1,200–6,000 Beans/min**, wider **1,200–12,000+** by host level, ~600
  Beans/min for random matches. ([TalentZin](https://talentzinagency.com/become-chamet-host-streamer/), [BitTopup app guide](https://bittopup.com/article/Chamet-App-How-It-Works-5-Key-Features-Explained))
- **Host earnings (unverified):** new hosts ~$100–$300/mo; actives $500–$2,000;
  top creators $5,000+. ([BitTopup payout guide](https://news.bittopup.com/news/chamet-host-payout-guide-2025-beans-to-cash-complete), [BitTopup earnings guide](https://news.bittopup.com/news/chamet-earnings-guide-how-to-make-500--5000-monthly-491939))
- **Payouts:** ~**$10 minimum**, multiples of $10, daily cash-out; India/Egypt
  hosts reportedly paid **via an agency**, agency commission **5–30%** of the
  team's trailing-30-day earnings. ([TalentZin](https://talentzinagency.com/become-chamet-host-streamer/), [livehosting.xyz](https://livehosting.xyz/chamet-agency-registration))

**Key validations for us:**
1. **Hosts setting their own per-minute rate is standard** — our just-shipped
   per-host rate feature (`Profile.audioRatePerMinuteMinor` /
   `videoRatePerMinuteMinor`, bounded ₹1–₹1000/min) matches the category.
2. **~40% platform cut** is a real competitor data point → our **30% default is
   competitive**.
3. **Prepaid coins + time-based gifting** is the norm — matches our wallet +
   gifts + per-minute billing.

## 5. Monetization model (category norm, mirrored by our build)

| Lever | Category norm | Our implementation |
| --- | --- | --- |
| Entry | text/group free; 1:1 paid | free discovery/chat; paid calls |
| Currency | prepaid coins | wallet (integer paise) + ledger |
| Call pricing | per-minute, often host-set | platform default + per-host rate, snapshotted |
| Commission | ~30–40% to platform | 30% default (admin-editable) |
| Gifts | time-/event-linked | virtual gifts (commission split) |
| Recharge | coin packs | `RECHARGE_PLANS` presets |
| Premium | badges/perks | premium badge via coins |
| Free trial | common hook | 15s platform-funded trial |

Everything here is **admin-editable** in our build (AppSetting + DEFAULT_SETTINGS),
so pricing/commission/trial are tunable without code.

## 6. Regulation & payments (India) — verify with counsel

- **IT Rules 2021:** a social/dating app is an **intermediary** → must appoint a
  **Grievance Officer**, acknowledge complaints in **24h**, resolve in **15
  days**; India-resident officers required above ~50 lakh users.
  ([Legal500 guide](https://www.legal500.com/intelligence/india/privacy/how-to-legally-launch-a-dating-app-like-tinder-in-india-a-comprehensive-legal-guide))
- **DPDP (data protection):** verifiable parental consent before processing data
  of under-18s; DPDP Rules notified **13 Nov 2025**, full-compliance deadline
  reported as **~May 2027**. Our **18+ age-gate at signup** is aligned, but KYC-
  grade age verification is a separate, heavier step (out of our scope — needs a
  KYC vendor). ([Global Dating Insights](https://www.globaldatinginsights.com/featured/india-considers-age-verification-for-social-media-and-dating-apps/), [TechTimes](https://www.techtimes.com/articles/328198/20260929/india-targets-under-18-social-media-via-contract-law-not-child-safety-data.htm))
- **Proposed KYC mandate:** a Parliamentary committee has *recommended* compulsory
  identity + age-tiered verification for social/dating platforms — **a
  recommendation, not law** as of early 2026; treat as pending. ([naraway](https://naraway.com/Blogs/dating-apps-india-rules-market-2026.html), [hidnn](https://hidnn.com/blog/50-kyc-dating-apps-india))
- **Payments / RBI:** recurring debits run on **RBI e-mandates** (first payment
  authenticated; auto-debits only up to **₹15,000**). No credible evidence found
  that gateways classify *dating apps* as "high-risk" — the only high-risk
  discussion concerned **adult-entertainment** merchants (vendor marketing, weak
  evidence). Our ethical guardrails (no paid sexual services) keep us out of that
  bucket; still, **confirm category/MDR directly with the chosen gateway**.
  ([indospay](https://indospay.com/blog/payment-gateway-adult-entertainment-india))

**Compliance implications for us (already partly built / to plan):**
- ✅ 18+ age-gate at signup; ✅ privacy-first (no DOB/contact/banking exposed);
  ✅ block/report + admin moderation; ✅ account deletion.
- ⬜ Named **Grievance Officer** + a visible grievance/contact flow before public
  launch.
- ⬜ A **KYC/identity vendor** for host verification and (if mandated) age — our
  verification flow stores only *status*, never documents, by design.
- ⬜ Confirm **payment-gateway category + e-mandate** handling with the (separate)
  Razorpay account before enabling live money.

## 7. Positioning takeaways

1. **The model is validated** — FRND's ₹367 cr FY26 on this exact mechanic.
2. **Our economics are competitive** — 30% commission vs ~37% (FRND implied) /
   ~40% (Chamet third-party); host-set rates match the category.
3. **Differentiate on trust/ethics** — explicit consent-based billing, no charge
   for unconnected/failed calls, no fake profiles/bots, privacy-first. These are
   the build's stated principles and a genuine wedge vs grey-area competitors.
4. **Biggest non-code gaps are compliance + payments + KYC**, all needing the
   founder/legal owner — not something code alone closes.

---

### Sources (all consulted)
- FRND: [Indian Television](https://indiantelevision.com/itv-news/frnd-nearly-doubles-fy26-revenue-to-rs-367-crore-net-profit-jumps-10-fold/) · [StartupCrunch](https://startupcrunch.in/frnds-revenue-nearly-doubles-to-%E2%82%B9367-crore-in-fy26-as-profit-rises-almost-10x/) · [IndiaQuotient](https://medium.com/@IndiaQuotient/solving-bharats-dating-problem-the-product-market-fit-pmf-journey-of-frnd-3f65607fba2a) · [Indian Startup Times](https://www.indianstartuptimes.com/startup-deep-dive/frnd-deep-dive/) · [frnd.app](https://frnd.app/) · [Dealroom](https://app.dealroom.co/companies/frnd)
- Chamet: [BitTopup earning guide](https://bittopup.com/article/Chamet-Beans-to-Cash-Complete-Host-Earning-Guide-2025) · [BitTopup app guide](https://bittopup.com/article/Chamet-App-How-It-Works-5-Key-Features-Explained) · [BitTopup payout guide](https://news.bittopup.com/news/chamet-host-payout-guide-2025-beans-to-cash-complete) · [TalentZin](https://talentzinagency.com/become-chamet-host-streamer/) · [livehosting.xyz](https://livehosting.xyz/chamet-agency-registration)
- Market size: [thereportcubes](https://www.thereportcubes.com/report-store/dating-apps-market-india) · [cognitivemarketresearch](https://www.cognitivemarketresearch.com/dating-apps-market-report) · [grandviewresearch](https://www.grandviewresearch.com/horizon/outlook/live-streaming-market/india) · [marketresearchfuture](https://www.marketresearchfuture.com/reports/india-live-streaming-market-44252) · [dataintelo](https://dataintelo.com/report/social-audio-market)
- Regulation/payments: [Legal500](https://www.legal500.com/intelligence/india/privacy/how-to-legally-launch-a-dating-app-like-tinder-in-india-a-comprehensive-legal-guide) · [Global Dating Insights](https://www.globaldatinginsights.com/featured/india-considers-age-verification-for-social-media-and-dating-apps/) · [naraway](https://naraway.com/Blogs/dating-apps-india-rules-market-2026.html) · [hidnn](https://hidnn.com/blog/50-kyc-dating-apps-india) · [TechTimes](https://www.techtimes.com/articles/328198/20260929/india-targets-under-18-social-media-via-contract-law-not-child-safety-data.htm) · [indospay](https://indospay.com/blog/payment-gateway-adult-entertainment-india)
