# Gap audit: pending features and UI gaps

Audited 2026-12-15 against `main` at `0f32081`, before the D2 shell work. Found by reading the code; A2 and A8 were also seen in the browser.

Priority: **P1** wrong behaviour or a likely viva question, **P2** missing feature or usability gap, **P3** polish.

## A. Bugs

| # | P | Gap | Where | Fix |
|---|---|---|---|---|
| A1 | P1 | Due date field says "UTC" but `new Date(value)` reads it as **local time**. In IST the stored time is 5 h 30 min earlier than typed. | `dashboard.js:190`, `:424` | Append `Z` before parsing, or relabel as local time and show both. |
| A2 | P1 | JSPs without a `page` directive are read as ISO-8859-1, so literal `••••••••`, `—`, `₹` come out garbled. | `auth.jsp`, `dashboard.jsp`, `inspector.jsp` | Add `<%@ page pageEncoding="UTF-8" %>` to the top of each. |
| A3 | P1 | Contract create, accept and add-milestone write **no audit row**, so `DRAFT -> ACTIVE` never shows in the Inspector. | `ContractService` (no `@Audited`) | Audit those three methods. |
| A4 | P1 | "Reclaim Overdue" shows on every `FUNDED` milestone, even before `dueAt + 48h`. It always returns 409. | `dashboard.js:74` | Disable with the unlock time shown. |
| A5 | P2 | Approve, Request Changes and Dispute stay visible after the review deadline passes. | `dashboard.js:83-103`, `:126-136` | Replace with "Review window closed, awaiting auto-release". |
| A6 | P2 | A milestone due date in the past is accepted. | `ContractController.AddMilestoneRequest` | Add `@Future` and a `min` on the input. |
| A7 | P2 | `spring.task.scheduling.enabled=false` is not a Spring Boot property, so the auto-release job still runs during tests. | `application-test.properties:9` | Gate scheduling with `@ConditionalOnProperty`. |
| A8 | P1 | The "Type" column under Recent Wallet Entries is **blank**: the page reads `e.type`, the API sends `transactionType`. | `dashboard.js:27` | Use `e.transactionType`. |

## B. Missing backend endpoints

| # | P | Endpoint | Why it is needed |
|---|---|---|---|
| B1 | P1 | `GET /api/milestones/{id}/disputes` (parties, arbitrator, admin) | Parties can never see the dispute reason, the outcome or the arbitrator's notes. `GET /api/disputes` is open queue only, arbitrator/admin only. |
| B2 | P2 | Deliverable metadata: add `sizeBytes`, `contentType`, `sha256`, `uploadedAt` to `MilestoneResponse` and the dispute view | SHA-256 is computed and stored but never shown. |
| B3 | P3 | Deliverable history per milestone | Only the latest version is reachable after a revision. |
| B4 | P3 | Contract decline / cancel | A freelancer cannot decline a `DRAFT`; an empty draft cannot be closed. Not in the spec, so optional. |
| B5 | P3 | Pagination or `limit` on inspector ledger and audit | All rows are fetched every 3 s. |
| B6 | P3 | A reason on "Request changes" | The freelancer is not told what to change. Needs a schema change; not in the spec. |

## C. Missing UI

| # | P | Gap | Status after D2 |
|---|---|---|---|
| C1 | P1 | Dispute reason uses `window.prompt` | Modal built (`EscrowUi.disputeReason`), **not wired** |
| C2 | P1 | Arbitrator resolve is two buttons and an unlabelled inline input | Modal built (`EscrowUi.resolveDispute`), **not wired** |
| C3 | P1 | Cancel and Reclaim fire with no confirmation | Modals built (`confirmCancel`, `confirmReclaim`), **not wired** |
| C4 | P1 | Approve (irreversible release) and Fund also fire with no confirmation | `EscrowUi.dialog` can do it; decide whether to add |
| C5 | P2 | Deliverable shows a bare download link, no name, size or hash | Drawer helper built; data needs B2 |
| C6 | P2 | No client-side 10 MB check before upload; a large file may drop the connection instead of showing `FILE_TOO_LARGE` (not reproduced) | Open |
| C7 | P2 | Add-milestone labels and the file input are not linked to their fields | Open (page rewrite) |
| C8 | P2 | Loading and empty states are plain text | Primitives built, pages not switched |
| C9 | P3 | Wallet shows the first 8 entries with no "view all" | Open |
| C10 | P3 | Inspector replaces its tables every 3 s, which clears text selection | Open |
| C11 | P3 | `/health-ui` has no offline Tailwind fallback | Open |

## D. Day 7

- [ ] 50 parallel approvals produce exactly one `RELEASE`
- [ ] Approve vs dispute race, 100 rounds
- [ ] Parallel idempotency key (an 8-thread version already exists in `FundingAndLedgerIntegrationTest`)
- [ ] Two final milestones settled together complete the contract
- [x] Dev endpoint returns 404 without the `dev` profile (`Day5GovernanceIntegrationTest`)
- [ ] `README.md`
- [ ] API docs
- [ ] Full test suite pass, recorded in `PROJECT_STATE.md`
- [ ] Separate DB users for app and migrations (`architecture.md` §6); the default is currently `root` with a blank password

## Suggested order

A8, A1, A2, A3 (small and visible in a viva), then wire C1-C3 with A4/A5, then B1 and B2, then Day 7 tests and docs.
