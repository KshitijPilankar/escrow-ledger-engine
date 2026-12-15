# D0 surface brief: Milestone Escrow

## Product grammar: "Ledger-grade calm"

A settlement tool, not a marketing site. Every screen answers: **how much money, where is it, what can I do now.**

- **Surfaces:** cool ink, 3 tiers, hairline borders, no card shadows. Dark only (`architecture.md` §7).
- **Type:** OS UI face (Segoe UI Variable first), monospace only for IDs and hashes. No web fonts: the viva may be offline.
- **Figures:** `₹1,23,45,678.00` (Indian grouping, always 2 decimals), tabular, right-aligned in columns, never truncated or wrapped.
- **Colour:** neutral by default. Green = money-moving action. Red = destructive or contested. Status hues appear only in pills and toasts.
- **Motion:** feedback only. 180-240 ms ease-out, press scale 0.97, nothing loops except a busy spinner or skeleton.
- **Rejected:** gradients, glass, emoji icons, sparkle icons, celebratory animation on money.

## Surfaces

| Surface | User and setting | Primary job | Density | Tone | Motion |
|---|---|---|---|---|---|
| `/login`, `/register` | Anyone; viva examiner watching a laptop or projector | Get in; dev quick-fill | Low | Plain, trustworthy | Minimal |
| `/dashboard` client | Payer, desktop, sometimes phone | Fund, then approve or challenge | Medium | Precise about consequences | Feedback only |
| `/dashboard` freelancer | Payee | See what is funded, submit, get paid | Medium | Reassuring, status first | Feedback only |
| `/dashboard` arbitrator | Neutral judge, desktop | Read evidence, decide once | Medium, focused | Even-handed: neither outcome favoured | Almost none |
| `/dashboard` admin (dev) | Presenter in a viva | Fast-forward deadlines | Low | Clearly marked as demo | Feedback only |
| `/inspector` | Examiner or admin, projector | Prove the books balance | High, tabular | Audit-like | None on refresh |

Colour temperature is cool for all surfaces; amber is reserved for "waiting" and "demo only".

## Laws applied

| Law | Decision |
|---|---|
| Fitts | The settlement action is the largest target on a milestone (44 px tall, first in the group); full width in the mobile bottom sheet. |
| Hick | Show only actions legal for this role **and** state **and** time. At most one solid button; secondary actions are quiet. |
| Von Restorff | Only the money-moving action is solid green. |
| Doherty | Every press acknowledges at once (press scale, busy spinner, top progress bar). Skeletons for first load. |
| Tesler | The system handles paise, idempotency keys and time zones; the user never does. |
| Peak-End | The confirm dialog states amount and recipient; the toast afterwards states what happened. |
| Postel | Trim input; accept what the backend accepts; keep typed text on any failure. |
| Proximity / Common Region | A milestone's amount, status, deadline and actions sit in one region. |
| Jakob | Native dialog behaviour: Esc closes, focus returns, destructive dialogs focus "Go back". |
| Aesthetic-Usability | Polish does not replace the checks in `docs/UI_GAP_AUDIT.md`. |

## Optimistic UI rule

**Money is never shown as moved before the server confirms it.** Money actions use an immediate *pending* state (busy button, progress bar). Balances and status pills change only from a server response. Optimistic updates are allowed for non-money actions (accept contract, add milestone) with visible rollback.

## Roles and states

Each data component ships: ideal, empty (with next action), loading skeleton, long or huge data, pending, error with retry, and role-blocked (disabled **with a reason**, never a dead button).

## Not done in this pass

No reference benchmarking and no `/design-lab` directions: the scope was D0 to D2. The login, dashboard and inspector pages were rewritten onto the tokens afterwards.
