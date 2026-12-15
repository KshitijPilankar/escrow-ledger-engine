# Gap audit: pending features and UI gaps

Audited 2026-12-15 against `main` at `0f32081`, before the D2 shell work. Found by reading the code; A2 and A8 were also seen in the browser. `file:line` references point at that commit.

Updated 2026-12-15 after Part 2: A1-A8, B1, B2, C1-C8 and C10 are done. Still open: B3-B6, C9, C11 and Day 7.

Priority: **P1** wrong behaviour or a likely viva question, **P2** missing feature or usability gap, **P3** polish.

## A. Bugs (all fixed)

| # | P | Gap | Fixed by |
|---|---|---|---|
| A1 | P1 | Due date field said "UTC" but was read as local time. | `dashboard.js` parses the value as UTC and shows the local equivalent under the field. |
| A2 | P1 | JSPs without a `page` directive were read as ISO-8859-1. | All views and fragments declare UTF-8. |
| A3 | P1 | Contract create, accept and add-milestone wrote no audit row. | `@Audited` on the three methods. The party view of `/api/inspector/audit` now includes `CONTRACT` rows. |
| A4 | P1 | "Reclaim" showed before `dueAt + 48h` and always returned 409. | Disabled until then, with the unlock time shown. |
| A5 | P2 | Approve, Request Changes and Dispute stayed visible after the review deadline. | Replaced with "Review window closed, awaiting auto-release". |
| A6 | P2 | A milestone due date in the past was accepted. | `@Future` on `dueAt` (422) and `min` on the input. |
| A7 | P2 | The auto-release job still ran during tests. | `SchedulingConfig` is gated by `escrow.scheduling.enabled`. |
| A8 | P1 | Wallet "Type" column was blank. | Reads `transactionType`. |

## B. Backend endpoints

| # | P | Endpoint | Status |
|---|---|---|---|
| B1 | P1 | `GET /api/milestones/{id}/disputes` (parties, arbitrator, admin): reason, outcome, arbitrator notes | Done |
| B2 | P2 | Deliverable `sizeBytes`, `contentType`, `sha256`, `uploadedAt` in `MilestoneResponse` and the dispute views | Done |
| B3 | P3 | Deliverable history per milestone. Only the latest version is reachable after a revision. | Open |
| B4 | P3 | Contract decline / cancel. A freelancer cannot decline a `DRAFT`; an empty draft cannot be closed. Not in the spec, so optional. | Open |
| B5 | P3 | Pagination or `limit` on inspector ledger and audit. All rows are fetched every 3 s. | Open |
| B6 | P3 | A reason on "Request changes". Needs a schema change; not in the spec. | Open |

## C. UI

| # | P | Gap | Status |
|---|---|---|---|
| C1 | P1 | Dispute reason used `window.prompt` | Done: `EscrowUi.disputeReason` |
| C2 | P1 | Arbitrator resolve was two buttons and an unlabelled input | Done: `EscrowUi.resolveDispute`, outcome and notes required |
| C3 | P1 | Cancel and Reclaim fired with no confirmation | Done: `confirmCancel`, `confirmReclaim` |
| C4 | P1 | Approve and Fund fired with no confirmation | Done: `confirmApprove`, `confirmFund` show amount and recipient |
| C5 | P2 | Deliverable showed a bare download link | Done: drawer with name, size, type, upload time, SHA-256, download |
| C6 | P2 | No client-side 10 MB check before upload | Done. What the server returns for an oversized file sent without the page is still untested. |
| C7 | P2 | Add-milestone labels and file input not linked to fields | Done |
| C8 | P2 | Loading and empty states were plain text | Done: skeletons and empty states |
| C9 | P3 | Wallet shows the first 8 entries with no "view all" | Open |
| C10 | P3 | Inspector replaced its tables every 3 s, clearing text selection | Done: rows update in place |
| C11 | P3 | `/health-ui` has no offline Tailwind fallback and still uses `slate-*` | Open |

## D. Day 7

- [x] 50 parallel approvals produce exactly one `RELEASE` (`Day7ConcurrencyStressTest`)
- [x] Approve vs dispute race, 100 rounds (found and fixed approve/reclaim on a `DISPUTED` milestone)
- [x] Parallel idempotency key, 20 threads (`Day7ConcurrencyStressTest`)
- [x] Two final milestones settled together complete the contract
- [x] Dev endpoint returns 404 without the `dev` profile (`Day5GovernanceIntegrationTest`)
- [x] `README.md`
- [x] API docs (table and payloads in `README.md` and `gemini.md`)
- [x] Full test suite pass, recorded in `PROJECT_STATE.md` (30/30)
- [ ] Separate DB users for app and migrations (`architecture.md` §6); the default is currently `root` with a blank password

## Suggested order

Day 7 tests, then `README.md` and API docs, then B5 and C9 if time allows.
