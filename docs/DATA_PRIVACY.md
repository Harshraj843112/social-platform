# Data Privacy

Privacy-first by design. Users present a public **nickname**, never a mandatory real name; sensitive
data is hidden **by the server**, not merely on screen. This document states what is collected, how it
is protected, and the user's controls. Most controls are **planned** for their phases; the principles
bind every phase from the start.

## Data collected (by role)

| Role | Collected (examples) | Sensitivity |
| --- | --- | --- |
| All | nickname, avatar/bio/interests, language prefs, device/push token, auth credentials (hashed) | public profile is low; credentials/device are sensitive |
| Customer | wallet balance, transactions, call/chat history | financial + behavioural (private) |
| Host | identity/KYC documents, adult-eligibility proof, bank/UPI payout details, earnings | highly sensitive — never public |
| Admin | moderation/audit records of their actions | internal |

**Data minimization:** collect only what a feature needs; KYC/payout data is collected only when a user
chooses to become a host.

## Hidden server-side (never returned by the API to unauthorized callers)

These are stripped from responses on the server — not just hidden in the UI:

- Identity / KYC / verification **documents**
- **Mobile number** and **email address**
- **Exact location** (discovery uses coarse/regional only)
- **Banking / UPI / payout** information
- Another user's private history, wallet, or earnings

Enforced by object-level authorization (IDOR checks) on every request; a role that may not see a field
gets a response with that field **absent**.

## Retention & deletion — *planned*

- Define retention windows per data type (e.g., financial/audit records kept per statutory needs;
  transient data expired sooner).
- **Account deletion** removes/anonymizes personal data **across all modules** (profile, chat, calls,
  wallet references, devices), while preserving the **append-only financial/audit records** required for
  integrity and legal compliance (anonymized where possible).
- **Data export**: a user can request a machine-readable copy of their personal data.

## Consent & transparency — *planned*

- Explicit consent for paid continuation of a call before any charge; clear, no dark patterns.
- Promotional notifications are **opt-in**; no fake online indicators or manufactured urgency.
- Clear disclosure that host conversations are paid services.

## Honest limitations

- The platform **cannot technically guarantee** prevention of screenshots, screen/call recording, or a
  user voluntarily disclosing contact details. We will not claim otherwise; mitigations (detection,
  reporting, moderation) reduce but do not eliminate this.
- **Adult-content handling** and compliance with **Indian IT/intermediary rules**, data-protection law,
  and payment-provider/KYC obligations require **legal sign-off before production**. Nothing here is a
  legal determination.
- No production data, real KYC, or real payments exist yet; integrations run against sandbox/mock.

## Current status (Phase 0)

The privacy architecture is in place (server-authoritative responses, log redaction of credentials/PII,
secrets kept out of the repo). The user-facing controls (export, deletion, consent flows) and the
field-level hiding land with their modules (Auth/Profile, Host, Wallet) and are tracked in
`IMPLEMENTATION_PROGRESS.md`.
