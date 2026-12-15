# Design system (D1 + D2 lock)

Grammar and rationale: [`DESIGN_BRIEF.md`](../DESIGN_BRIEF.md). Single source of truth for values: [`tokens.css`](../src/main/resources/static/css/tokens.css).

## Rules

- New styles use semantic tokens, never raw hex or Tailwind `slate-*`. Only `/health-ui` still uses `slate-*`.
- `tokens.css` is plain CSS (no `@apply`, no `@theme`) so it works offline and without Tailwind. Component classes sit in `@layer components`, so a Tailwind utility on the same element wins.
- One solid button per action group: `btn--settle` (money moves) or `btn--danger` (destructive or contested). Everything else is `btn--quiet` or `btn--neutral`.
- Money: `.money` for a figure, `td.num` for columns. Signed values carry `+` or `-` as well as colour.
- Status: always `EscrowApi.statusBadge(status)`. It renders label, icon and colour.
- Motion: tokens only. No animation on polled refreshes.

## Primitives

| Need | Use |
|---|---|
| Confirm or collect input | `EscrowUi.dialog({ title, description, summary, fields, confirmLabel, tone, onConfirm })` |
| Open dispute | `EscrowUi.disputeReason({ id, title, amountPaise })` |
| Arbitrator decision | `EscrowUi.resolveDispute(disputeRow)` |
| Fund / approve and release | `EscrowUi.confirmFund(m)` / `EscrowUi.confirmApprove(m)` |
| Cancel / reclaim | `EscrowUi.confirmCancel(m)` / `EscrowUi.confirmReclaim(m)` |
| Deliverable / dispute details | `EscrowUi.deliverableDetails(row)` / `EscrowUi.disputeDetails(m)` |
| Read-only details | `EscrowUi.drawer({ title, content })` |
| Pending button | `EscrowUi.withBusy(button, task)` |
| Empty / loading | `EscrowUi.emptyState({...})` / `EscrowUi.skeleton(rows)` |
| Notification | `EscrowApi.toast(message, 'success' \| 'error' \| 'info')` |
| Status | `EscrowApi.statusBadge(status)` |

Preset dialogs call the API themselves and resolve `{ confirmed }`; the caller only refreshes its data.

## Request behaviour (`api.js`)

- An identical write already in flight is joined, not resent.
- A dialog keeps one `Idempotency-Key` while its values are unchanged, so retry is safe.
- A lost connection becomes `NETWORK_ERROR` with a plain message.
- A 401 on a signed-in page redirects to `/login`.

## Contrast (computed from `tokens.css`, 46 pairs, 0 failures)

| Pair group | Lowest ratio | Required |
|---|---|---|
| Text on the four surfaces | 5.50 | 4.5 |
| Signed money on surfaces | 7.18 | 4.5 |
| Text on buttons (all states) | 5.34 | 4.5 |
| Pill text on pill fill | 7.97 | 4.5 |
| Toast text | 13.91 | 4.5 |
| Form control border | 3.54 | 3.0 |
| Focus ring | 6.93 | 3.0 |

Hairline borders are decorative and exempt. Light theme: N/A, the spec is dark only.
