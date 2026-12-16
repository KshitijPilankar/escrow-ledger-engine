# Dashboard (workspace)

> **v2.1 delta (2026-12-16, branch `feat/ui-v2.1-opus`).** Wins over everything below, including the Stage 5/6 note.
>
> - **Shell.** Persistent left sidebar (240 px) from 1024 px up: brand, **Workspace**, **Ledger Inspector** (hidden for arbitrators), live wallet badge (client and freelancer), dev role switcher (dev profile only), account and **Sign out** docked at the bottom. Below 1024 px a top bar with a menu button opens the same sidebar as a slide-over drawer (scrim, Escape closes, focus returns to the button, page behind is inert).
> - **KPI strip (protected anchor)** above the contracts, three cards, computed in the browser from `/api/wallet`, `/api/contracts` and `/api/disputes` (no backend change):
>   - Client: **Wallet balance** · **Locked in escrow** (funded + submitted + disputed) · **Settled** (released, with refunded as the note).
>   - Freelancer: **Wallet balance** · **Locked for you** · **Released to you** (refunded to clients as the note).
>   - Admin: **Locked in escrow** · **In dispute** · **Settled** (all contracts).
>   - Arbitrator: **Open disputes** · **Waiting for a decision** (₹) · **Oldest dispute** (relative time).
>   - States: loading (skeleton bars at final height), empty (₹0.00 with a plain note, never blank), error (— and "Could not load"), extreme (one step smaller past 14 characters, never wraps), role (each role gets its own three), optimistic N/A (read-only). Values update in place; no count-up.
> - The old wallet balance card is now the first KPI card (`#wallet-balance-card` kept). **Recent wallet activity** stays below the contracts.

> **As built after Stages 5 and 6 (2026-12-16).** Where this note and the text below differ, this note wins.
>
> - No wallet chip in the nav. The wallet card and activity sit below the contracts.
> - **New contract** is a disclosure under the "Contracts and milestones" heading (client only). It opens itself when the client has no contracts.
> - Finished milestones are compact: title, amount, one sentence, actions. No stepper.
> - Status pills were removed from milestone and dispute cards; the stepper and the next-step sentence carry the state.
> - Deliverable details live only in the **Deliverable details** drawer.
> - Wallet empty copy: client "Refunds appear here.", freelancer "Payments appear here when a milestone is released."
> - Past the grace period the freelancer reads "… can already take the money back."
> - A lost connection shows only the offline bar, not an extra toast.
> - Motion: press feedback and dialog or drawer entry only. Nothing animates when data refreshes.

**Route / entry point:** `GET /dashboard`. After sign-in, from the nav brand, and from the landing page for signed-in users. One view, `dashboard.jsp`, with four role variants decided on the server.
**Roles:** Client, Freelancer, Arbitrator, Admin (dev profile only). Anonymous users are redirected to `/login`.

Lenses applied: `ux-heuristics` (PRD section 8: U1, U2, U4, U5, U6, U7, U9) and `design-everyday-things` (PRD section 9). The page also carries the **4-step milestone stepper** and the **"What happens next?"** cue.

## Purpose
Show where each milestone is and what the signed-in person should do next. One primary action per milestone, and it is always the action that matches the stepper's current step.

## Surface & Grammar
| Variant | User and setting | Primary job | Density | Tone | Motion |
|---|---|---|---|---|---|
| Client | Payer, desktop, sometimes phone | Lock funds, then approve or challenge | Medium | Precise about consequences | Feedback only |
| Freelancer | Payee, desktop, phone to check payment | See what is locked, deliver, get paid | Medium | Reassuring, status first | Feedback only |
| Arbitrator | Neutral judge, desktop | Read the evidence, decide once | Medium, focused | Even-handed: neither outcome favoured | Almost none |
| Admin (dev) | Presenter, projector | Fast-forward deadlines for a demo | Low | Clearly marked as demo | Feedback only |

Light-Mode FinTech tokens. Money moving actions are the only green; contested actions the only red. **No animation on refreshed or polled data** (values and the stepper update in place).

## User Flow (client example)
1. Arrives from sign-in. Sees the wallet balance and the contracts list.
2. Creates a contract (freelancer's email, title, review window), then adds milestones (title, amount, due date).
3. The freelancer accepts the contract. The client presses **Lock ₹45,000.00** on a milestone and confirms.
4. The stepper moves to Funded. The freelancer delivers. The stepper moves to Submitted and the cue says when the review closes.
5. The client presses **Approve and release** (or asks for changes, or raises a dispute). The stepper reaches Released and a toast says what happened.
Exits and failure paths: dispute opens the dispute flow; reclaim after the due date plus 48 hours; session or network failures keep the page and say why (see state 6).

## Page layout

```
[Dev bar]  DEV ONLY · Viewing as [Client] [Freelancer] [Arbitrator] [Admin]
[Nav] Brand  Dashboard  Ledger Inspector            Wallet ₹1,23,45,678.00  Aarav Mehta · Client  Sign out
------------------------------------------------------------------------------------------
Your workspace                                                         [ Refresh ]
Signed in as Aarav Mehta · Client
------------------------------------------------------------------------------------------
[ KPI: Wallet balance  ₹…  "Refunds are returned here" ]  [ Recent wallet activity (8) + View all ]
[ New contract (client only) ]
[ Contracts and milestones ]
   Contract card: title · "with Priya Nair" · status pill · progress "1 of 3 released · ₹45,000.00 of ₹1,35,000.00"
      Milestone card:  Milestone 2 of 3 · Homepage design          ₹45,000.00     [Funded]
                       ( 1 Pending )──( 2 Funded )──( 3 Submitted )──( 4 Released )
                       What happens next? …                          [ Approve and release ] (the one solid button)
                       quiet actions: Request changes · Raise a dispute        details: Due, Review by, file
```

The page `<h1>` reads **Your workspace**. The literal `CLIENT Workspace` that a test looks for sits in a non-visible `data-workspace` attribute on `<main>` (approved, PRD section 14 decision 1).

## 4-step visual milestone stepper

Component: `EscrowUi.stepper(status, context)` (Stage 3). Appears on every milestone card, in the freelancer's view, in the arbitrator's dispute card, and in the landing page example.

### Steps

| # | Label | Meaning for a person | Reached when status is |
|---|---|---|---|
| 1 | **Pending** | Waiting for the client to lock the money | `PENDING_FUNDING` |
| 2 | **Funded** | Money is locked in escrow, freelancer works | `FUNDED` |
| 3 | **Submitted** | Work delivered, client reviewing | `SUBMITTED` |
| 4 | **Released** | Money paid to the freelancer | `RELEASED` |

### Visual states of a step

| Step state | Look | Never colour alone |
|---|---|---|
| Done | Filled brand circle (`--color-step-done`), white tick, line to the next step filled brand | Tick plus the word |
| Current | Brand ring (`--color-step-current`), step number, label in strong ink | `aria-current="step"` plus the word |
| Upcoming | Hollow circle, 3:1 ring (`--color-step-todo`), muted label, grey line | Number plus the word |
| Released reached | Final circle filled green (`--color-step-final`), tick | Tick plus "Released" |

### Mapping from every status (including the 3 that are not on the main path)

| Status | Stepper shows | Extra shown below the stepper |
|---|---|---|
| `PENDING_FUNDING` | 1 current, 2-4 upcoming | none |
| `FUNDED` | 1 done, 2 current | If `revisionCount > 0`: chip **Changes requested (1 of 2)** |
| `SUBMITTED` | 1-2 done, 3 current | Review deadline chip |
| `RELEASED` | 1-3 done, 4 final green | none |
| `DISPUTED` | Done up to Submitted if a deliverable exists, else up to Funded; the next step is replaced by a red **Paused: dispute open** marker with the alert icon (`--color-step-branch-fg`) | Dispute summary link |
| `REFUNDED` | 1-2 done, step 4 becomes a teal **Refunded** end-cap with the back-arrow icon | none |
| `CANCELLED` | 1 done, steps 2-4 dimmed, step 2 becomes a neutral dashed **Cancelled** end-cap | none |

The stepper never invents history: `DISPUTED` uses the presence of a deliverable (`latestDeliverableId`) to decide whether the milestone had reached Submitted.

### Responsive and accessibility

| Item | Spec |
|---|---|
| 640 px and up | Horizontal, four equal columns, line between nodes |
| 390 px | Vertical list, node on the left, label and one-line caption on the right, same order |
| Markup | `<ol aria-label="Milestone progress">`; each `<li>` has visually hidden state text ("completed", "current step", "not reached yet") |
| Captions | Optional one-line caption under each label on the current and done steps (for example "Locked on 14 Dec, 3:20 pm") |
| Motion | None on polled or refreshed data. Optional single 200 ms fill after the user's own action (Stage 5, reduced motion removes it) |
| Contrast | Tick on filled step 5.03:1, upcoming ring 3.39:1, Released fill 5.34:1 |

## "What happens next?" cue

A muted sentence directly under the stepper (above the actions). It says what the system does, what the viewer can do, and by when. Times are local and human.

| Status | Client sees | Freelancer sees |
|---|---|---|
| Contract `DRAFT` | "Waiting for Priya to accept the contract. You can add milestones while you wait." | "Aarav invited you. Accept the contract to start. Nothing is locked yet." |
| `PENDING_FUNDING` | "Lock ₹45,000.00 to start. Priya begins once the money is locked. You can cancel until then." | "Waiting for Aarav to lock ₹45,000.00. You do not need to start yet." |
| `FUNDED` | "₹45,000.00 is locked. Priya is due to deliver by 20 Dec, 6:00 pm. If nothing arrives, you can take the money back from 22 Dec, 6:00 pm." | "₹45,000.00 is locked for you. Deliver by 20 Dec, 6:00 pm." |
| `FUNDED` after changes requested | "Priya is revising. Changes requested 1 of 2. New due date 23 Dec, 3:20 pm." | "Aarav asked for changes. Revise and deliver again by 23 Dec, 3:20 pm." |
| `SUBMITTED` | "Review Priya's work by 19 Dec, 3:20 pm. Approve to pay her, ask for changes, or raise a dispute. If you do nothing, ₹45,000.00 is paid to Priya automatically at that time." | "Aarav is reviewing. If he does nothing, you are paid automatically on 19 Dec, 3:20 pm." |
| `SUBMITTED`, window closed | "The review window is closed. ₹45,000.00 will be paid to Priya automatically within a minute." | "The review window is closed. Your payment is on its way automatically." |
| `DISPUTED` | "A dispute is open. A neutral arbitrator will decide who receives ₹45,000.00. Nothing moves until then." | same, with the freelancer's name swapped |
| `RELEASED` | "Done. ₹45,000.00 was paid to Priya on 19 Dec, 3:22 pm." | "Done. ₹45,000.00 is now in your wallet (19 Dec, 3:22 pm)." |
| `REFUNDED` | "₹45,000.00 was returned to your wallet on 24 Dec, 9:00 am." | "The milestone was refunded to Aarav on 24 Dec, 9:00 am." |
| `CANCELLED` | "This milestone was cancelled before any money was locked." | same |

Arbitrator: the dispute card says "Decide who receives ₹45,000.00. The full amount goes to one side and this cannot be undone." Admin: "Fast-forward this deadline to show what the system does next."

## Milestone card anatomy

| Part | Content | Rule |
|---|---|---|
| Title row | `Milestone 2 of 3 · Homepage design` and the status pill | Title wraps, pill never wraps |
| Amount | `₹45,000.00` (`money`, tabular, `nowrap`) on the right | Never truncated |
| Stepper | As above | Directly under the title |
| Cue | "What happens next?" sentence | One to two lines |
| Actions | At most one solid button, then quiet ones | Settle action 44 px, first in the group |
| Details | Due, Review by, Deliverable (`homepage-v2.zip · 2.4 MB`), Description (clamped 6 lines) | Muted labels above values |

## Displayed Data
| Field | Source | Display format (human copy) | Notes |
|---|---|---|---|
| Greeting | `currentUserName` | `Signed in as Aarav Mehta · Client` | No email, no id. Email appears only on the account menu title attribute |
| Wallet balance | `GET /api/wallet` | `₹1,23,45,678.00`, `money--lg`. Sub-line for a client: "Refunds are returned here. Locking a milestone is paid through the payment gateway, not from this balance." For a freelancer: "Released payments land here." | Shrinks one step above 14 characters, never wraps. Backend fact: Fund debits the gateway, so a client's wallet only ever receives refunds |
| Wallet activity | `GET /api/wallet/entries` | When: `Today, 2:02 pm`. What: `Paid by Aarav Mehta · Homepage design` (freelancer, a release) or `Refunded · Homepage design` (client). Amount: `+ ₹45,000.00` | Wallet rows are only releases and refunds, so the sign is always `+`. First 8, then "View all" |
| Contract title | `title` | As typed | Wrap, never truncate |
| Counterparty | `clientName` / `freelancerName` | `with Priya Nair` (client view) or `from Aarav Mehta` (freelancer view) | Never an id |
| Contract status | `status` | Pill: Draft, Active, Completed, Cancelled | `EscrowApi.statusBadge` |
| Contract progress | derived from milestones | `1 of 3 released · ₹45,000.00 of ₹1,35,000.00` | Goal-gradient, tabular |
| Review window | `reviewWindowHours` | `72 hours to review` | |
| Milestone label | `seq`, milestone count | `Milestone 2 of 3` | Never `ID 7` |
| Due | `dueAt` | `Due 20 Dec, 6:00 pm` (adds the year when not this year; full value in `title`) | Local time, never UTC |
| Reclaim unlock | `dueAt` + 48 h | `Unlocks 22 Dec, 6:00 pm` | |
| Review by | `reviewDeadline` | `Review by 19 Dec, 3:20 pm` | |
| Changes requested | `revisionCount` | `Changes requested 1 of 2` | Hidden when 0 |
| Deliverable | `latestDeliverable*` | `homepage-v2.zip · 2.4 MB · uploaded 14 Dec, 3:20 pm` | Name truncated in the middle at 32 characters, full in `title` |
| Dispute | `latestDisputeStatus`, dispute rows | `Dispute open` with a link to details | Never `Dispute #3` |
| Arbitrator row | `GET /api/disputes` | `Homepage design · Website redesign`, amount, `Opened by Priya Nair`, reason text | Reason is pre-wrapped, clamped with "Show more" |
| Admin row | funded and submitted milestones | `Homepage design · Website redesign`, status, next deadline in local time | Dev only |
| New contract form | user input | Labels: Freelancer's email, Contract title, Review window (hours) | |
| Add milestone form | user input | Labels: Milestone title, Amount (₹), **Due date and time** (local) with hint "Priya will see this as 20 Dec, 6:00 pm" | No "UTC" anywhere; JS converts |

Name resolution: the page builds a name book from `GET /api/contracts` (party names are included for every role) plus the signed-in user. See PRD section 10.

## Error copy map (state 6)

| Code | Shown |
|---|---|
| `CSRF_INVALID`, 401 with a user id | "Your session changed in another tab. Reload this page to continue." (with a **Reload** button) |
| `INVALID_TRANSITION` | "This milestone changed while you were looking. We refreshed it. Check its new status and try again." |
| `REVIEW_WINDOW_EXPIRED` | "The review window has closed. The payment will be released automatically." |
| `MAX_REVISIONS_REACHED` | "You have used both change requests. You can approve or raise a dispute." |
| `GRACE_PERIOD_ACTIVE` | "You can take the money back from 22 Dec, 6:00 pm." |
| `FORBIDDEN` | "Your account cannot do this." |
| `SELF_CONTRACT` | "You cannot create a contract with yourself. Use the freelancer's own email." |
| `FREELANCER_NOT_FOUND` | "We could not find a freelancer with that email. Check the address, or ask them to create an account first." |
| `INVALID_FREELANCER` | "That email belongs to an account that is not a freelancer." |
| `INVALID_AMOUNT` | "Enter an amount greater than ₹0.00." |
| `FILE_TOO_LARGE` | "That file is over 10 MB. Choose a smaller one or compress it." |
| `INVALID_FILE` | "We could not read that file. Choose a different one." |
| `DISPUTE_ALREADY_OPEN` | "A dispute is already open for this milestone." |
| `DISPUTE_ALREADY_RESOLVED` | "This dispute has already been decided." |
| `VALIDATION_ERROR`, `INVALID_INPUT` | The server's field message, shown under the field it names |
| `*_NOT_FOUND` | "We could not find that. It may have been removed. Refresh the page." |
| `NETWORK_ERROR` | "We could not reach the server. Nothing was changed. Try again." |
| 5xx | "Something went wrong on our side. Nothing was changed. Try again in a moment." |

## Required Components
Existing: `panel`, `money`, `pill` (`statusBadge`), `btn`, `dialog` presets (`confirmFund`, `confirmApprove`, `confirmCancel`, `confirmReclaim`, `disputeReason`, `resolveDispute`), `drawer`, `emptyState`, `skeleton`, `toast`, `data-table--stack`, `field`, `input`.
New in Stage 3: `Stepper`, `NextCue`, `ContractProgress`, `NameBook` (data helper), `formatWhen` (human local time), `DevRoleSwitcher`, `SessionChangedBar`, `OfflineBar`, `btn--primary`, `Disclosure` for completed milestones.

## States
Each applies to the whole page and to each list inside it.

| # | State | What the user sees / can do |
|---|---|---|
| 1 | Ideal | **Client:** wallet card, recent activity, new-contract form, two contracts, one with three milestones at Funded, Submitted and Released. **Freelancer:** wallet card, activity, contracts with an Accept button on drafts and a Deliver button on funded milestones. **Arbitrator:** two open dispute cards, each with the stepper frozen at its pause, no wallet, no new-contract form. **Admin (dev):** demo fast-forward list and all contracts. Exactly one solid button per milestone. |
| 2 | Empty | **Client, no contracts:** "You have no contracts yet. Create one to lock your first milestone." with the **New contract** form already open above it. **Freelancer, no contracts:** "No contracts yet. When a client adds you by email, it appears here. Your email: priya@example.com." (their own email, with a Copy button). **Arbitrator, no disputes:** "No open disputes. A dispute appears here when a client or freelancer raises one." **Wallet activity empty:** "No wallet activity yet. Entries appear when money is locked or paid." **Contract with no milestones:** "No milestones yet. Add the first one below." |
| 3 | Loading skeleton | First load only: a KPI skeleton and two contract-card skeletons with a four-dot stepper bar, same heights as the real cards, so nothing shifts. Refresh and polling update values in place; skeletons are never re-shown. |
| 4 | Extreme / messy data | Contract title of 160 characters wraps. A contract with 40 milestones shows the first open ones and a **Show 32 completed** disclosure. Amount `₹99,99,99,999.00` stays on one line (the card scrolls horizontally inside its own container rather than clipping, and the KPI steps down one size). Name of 80 characters or non-Latin script wraps. Description of 2,000 characters is clamped to 6 lines with **Show more**. Deliverable name of 200 characters truncates in the middle with the full name in `title`. 100+ wallet entries: 8 shown and **View all**. At 390 px the wallet table stacks (existing `data-table--stack`) and the stepper goes vertical. |
| 5 | Optimistic UI | **Money actions are not optimistic.** Pressing **Lock**, **Approve and release**, **Reclaim** or **Resolve** shows an immediate pending state: busy button, top progress bar, and the current stepper step relabels to "Locking…" / "Releasing…" with the ring held. The balance and the stepper advance **only after the server confirms**, and a toast says what happened. **Non-money actions** (accept contract, add milestone, create contract) show the new row at once with a dashed border and "Saving…"; on failure the row is removed, the form is refilled, and a toast says why. |
| 6 | Error / offline | Plain cause and retry from the error map; dialogs stay open with the typed values kept. Offline: a strip under the nav, "You are offline. Showing what we last loaded at 2:02 pm. Changes are off until you reconnect." with **Try again**; write buttons are disabled with that reason. Session changed in another tab (dev role switch): the bar from PRD section 11 and writes disabled until reload. |
| 7 | Role / permission | Hide what can never apply to the role: freelancer has no Lock or New contract; client has no Deliver or Accept; arbitrator has no wallet, no contracts list and no Inspector link; Admin has no wallet. **Disable with a reason** what applies to the role but not now: Reclaim before unlock ("Unlocks 22 Dec, 6:00 pm, 48 hours after the due date"); Approve after the window ("Review window closed, payment is automatic"); Request changes after two uses ("You have used both change requests"). Never a dead button. Dev-only: the role switcher and the Admin fast-forward panel, absent in production. |

### Role and action matrix (state 7 detail)

| Action | Client | Freelancer | Arbitrator | Admin |
|---|---|---|---|---|
| Create contract | yes | hidden | hidden | hidden |
| Accept contract (draft) | hidden | yes | hidden | hidden |
| Add milestone | yes (draft or active) | hidden | hidden | hidden |
| Lock funds (Pending) | yes | hidden | hidden | hidden |
| Cancel (Pending) | yes | hidden | hidden | hidden |
| Deliver work (Funded) | hidden | yes | hidden | hidden |
| Approve and release, Request changes (Submitted) | yes, disabled after the window | hidden | hidden | hidden |
| Raise a dispute (Funded or Submitted) | yes | yes | hidden | hidden |
| Reclaim (Funded, after due date plus 48 h) | yes, disabled until then | hidden | hidden | hidden |
| Resolve dispute | hidden | hidden | yes | hidden |
| Fast-forward a deadline | hidden | hidden | hidden | yes (dev) |

## AI Patterns
N/A. No AI features.

## Human Copy Check
- [x] No IDs, raw enums, raw UTC, seed values or null/undefined shown (`Milestone 2 (ID 7)`, `Contract #1`, `Dispute #3`, `Milestone ID 7` all replaced; role shown as "Client")
- [x] Every label is plain language, including the due-date field (local time, no "UTC")
- [x] Every milestone has a "What happens next?" sentence

## Test-pinned markers (must remain in the HTML)
For a client: `CLIENT Workspace` (in `data-workspace`), the signed-in name, `id="create-contract-form"`, `id="contracts-container"`, `id="nav-logout-btn"`, `/js/dashboard.js`. Day 4 to 7 tests exercise the API only, so JS markup can change freely.

## Open Questions
1. Resolved: button verbs are "Lock funds", "Deliver work", "Approve and release" (PRD section 14 decision 4).
2. Should Freelancer see a "Payments to expect" total across contracts? Not specced; adds a number to a medium-density screen. Recommendation: no for this pass.
3. Money direction (verified in `architecture.md` and the ledger): **Fund** moves money from the payment gateway into the milestone's escrow, **Release** moves it from escrow to the freelancer's wallet, **Refund** from escrow to the client's wallet. A client's wallet therefore never pays for a milestone, and there is no "insufficient funds" case. Copy follows this everywhere ("You pay ₹45,000.00 through the payment gateway", not "from your wallet").
