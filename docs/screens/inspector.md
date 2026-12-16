# Live Ledger & Audit Inspector

> **v2.1 delta (2026-12-16, branch `feat/ui-v2.1-opus`).** Wins over everything below, including the Stage 5/6 note.
>
> - Same sidebar shell as the dashboard.
> - **Health strip (protected anchor), admin only**, at the top of the page: **Books balanced** (or **Needs attention**) · **Unbalanced transactions** n · **Balance drift** n accounts · a quiet **Refresh** button that runs the same poll at once. States: loading ("Checking…", figures as —), ok (green, check icon), bad (red, alert icon, `role="alert"`), stale (keeps the last values; the existing stale bar explains), role (not rendered for client or freelancer: health covers every account, which they cannot see).

> **As built after Stages 5 and 6 (2026-12-16).** Where this note and the text below differ, this note wins.
>
> - No **Refresh now** button (it polls every 3 seconds), no health tiles (the banner says the same), no on-page anchor links, no notes under Money trail or Audit trail.
> - The sticky-header scroll box applies from 768 px up, so phones have one scroll, not two.
> - While text is selected in a table, new data waits and appears when the selection is released.
> - Motion: none.

**Route / entry point:** `GET /inspector`. From the nav ("Ledger Inspector"), and from the landing page's "See how the ledger proves it" link (after sign-in).
**Roles:** Client and Freelancer (their own accounts and activity), Admin (everything, plus ledger health). Arbitrator is redirected to `/dashboard` by the server and the nav hides the link. Anonymous users are redirected to `/login`.

Lenses applied: `ux-heuristics` (PRD section 8: U1, U2, U7, U8) and `design-everyday-things` (conceptual model: "a record anyone can read and nobody can change").

## Purpose
Let someone prove that the books balance and trace any rupee: where it is now (accounts), how it moved (money trail), and who changed what (audit trail). It is read-only; the one control is **Refresh now**.

## Surface & Grammar
- **User:** an examiner or the admin on a laptop or projector; a client or freelancer checking their own money.
- **Environment:** often projected, possibly offline, read at a distance. High text contrast, tabular figures, no motion.
- **Primary job:** answer "is everything accounted for?" in one glance, then drill in.
- **Density:** high, tabular, but readable (14 px table text, 44 px tap targets for controls).
- **Tone:** audit-like, neutral, plain words.
- **Motion level:** none. Polling every 3 seconds updates rows in place; no flashes, no count-ups, no skeleton re-show, text selection is kept.
- **Reference patterns:** Stripe Balances (`1:31`): summary bar, legend with figures, table, dashed empty state.

## User Flow
1. Arrives from the nav. Admin sees the health banner first; a party sees a one-line explainer.
2. Reads the Accounts section: who holds how much.
3. Scrolls to the Money trail: each movement, from where to where.
4. Opens the Audit trail to see who did what and when.
5. Optionally switches on **Show accounting columns** for debit and credit.
Exits: back to the dashboard; nothing here changes data.

## Page layout

```
[Dev bar]
[Nav]  Brand  Dashboard  Ledger Inspector                          Aarav Mehta · Client  Sign out
----------------------------------------------------------------------------------------------
Live Ledger & Audit Inspector                                   Updated 2:02:11 pm  [Refresh now]
Read-only view of where every rupee is and why it moved. Updates every 3 seconds.
 > How to read this page (disclosure, 3 bullets)
----------------------------------------------------------------------------------------------
ADMIN ONLY  [ Books balance: every transaction adds up to zero and every account matches its entries ]
            [ Transactions out of balance  0  All good ]  [ Accounts that disagree with their entries  0  All good ]
 on this page:  Accounts · Money trail · Audit trail          (anchor links, 1024 px and up)
----------------------------------------------------------------------------------------------
Accounts and balances        [ All | Wallets | Escrow ]
   Account                       Kind     Belongs to        Balance
   Priya Nair's wallet           Wallet   Priya Nair      ₹45,000.00
   Escrow for Homepage design    Escrow   Aarav Mehta     ₹0.00
   Payment gateway               Gateway  Platform      −₹1,35,000.00      (admin only)
Money trail                                               [ ] Show accounting columns
   When          What happened      Milestone         From → To                                    Amount      Done by
   Today, 2:02pm Paid to freelancer Homepage design   Escrow for Homepage design → Priya's wallet  ₹45,000.00  Aarav Mehta
Audit trail
   When          Who                What changed
   Today, 2:02pm Aarav Mehta        Approved and released "Homepage design"     Submitted → Released
```

`<h1>` text stays **Live Ledger & Audit Inspector** (pinned by a test, and a fair product name for the audience). The three container ids stay: `inspector-accounts-container`, `inspector-ledger-container`, `inspector-audit-container`.

## Displayed Data

### Header
| Field | Source | Display format (human copy) | Notes |
|---|---|---|---|
| Last updated | client clock after each successful poll | `Updated just now`, then `Updated 2:02:11 pm` after 1 minute | Local time, never `UTC` (replaces `14:02:11 UTC`) |
| Explainer | static | "Read-only view of where every rupee is and why it moved. Updates every 3 seconds." | |
| How to read this page | static disclosure | 1. Every movement is recorded as one amount going from one account to another. 2. An account's balance is the sum of its entries. 3. Entries are never edited or deleted, so what you see is the whole history. | Conceptual model |

### Health banner and tiles (Admin only; `GET /api/inspector/health`)
| Field | Source | Display format | Notes |
|---|---|---|---|
| Banner, healthy | `healthy` true | Green with a check icon: "Books balance: every transaction adds up to zero and every account matches its entries." | Icon plus words, not colour alone |
| Banner, unhealthy | `healthy` false | Red with an alert icon: "Needs attention: 1 transaction does not add up to zero." (counts from the two fields) | Role `alert` |
| Tile 1 | `unbalancedTransactions` | "Transactions out of balance", figure `0`, verdict "All good" or "Needs attention" | `stat` tile, tabular |
| Tile 2 | `mismatchedAccounts` | "Accounts that disagree with their entries", figure `0`, verdict as above | |
| Party view | none | No banner and no tiles: only an admin can call health, and the page must not claim "books balance" without data | Honesty |

### Accounts (`GET /api/inspector/accounts`)
| Column | Source | Display format | Notes |
|---|---|---|---|
| Account | `type`, `userId`, `milestoneId` | Wallet: `Priya Nair's wallet`. Escrow: `Escrow for Homepage design`. Gateway: `Payment gateway`. Never `#12 ESCROW` | From the name book |
| Kind | `type` | Wallet, Escrow, Gateway | Gateway is the account called EXTERNAL in the schema |
| Belongs to | `userId` | Name, or `You`, or `Platform` | Never `User #3` |
| Balance | `balancePaise` | `₹1,23,45,678.00` right-aligned, tabular, `nowrap`. Negative shown `−₹1,35,000.00` with the minus sign | Gateway balance is negative by design (money left it); a muted note says "The gateway funds escrow, so it shows the total paid in as a negative." |

Filter chips (All, Wallets, Escrow) change what is listed; they do not refetch.

### Money trail (`GET /api/inspector/ledger`)
| Column | Source | Display format | Notes |
|---|---|---|---|
| When | `createdAt` | `Today, 2:02 pm`, `Yesterday, 4:10 pm`, `14 Dec, 3:20 pm` (year added when not this year); the full local date and time in `title` | Replaces `2026-12-15 14:02:11 UTC` |
| What happened | `type` | `FUND` → **Locked in escrow**, `RELEASE` → **Paid to freelancer**, `REFUND` → **Returned to client** | Label map, never the raw enum |
| Milestone | `milestoneTitle` | The title, clipped to one line with the full text in `title` | Never `#2 Homepage design` |
| From → To | debit and credit accounts | `Payment gateway → Escrow for Homepage design`, `Escrow for Homepage design → Priya's wallet` | Plain names, an arrow glyph with the word "to" for screen readers |
| Amount | `amountPaise` | `₹45,000.00`, right-aligned, tabular | One figure per row; the pair shares it |
| Done by | `actorId` | Name, `You`, or **Automatic release** when there is no actor | Never `User #3` or blank |
| Accounting columns (toggle) | `debitAccountType`, `creditAccountType` | Adds `Debit (−)` and `Credit (+)` with the account names and amounts | Off by default (PRD U8) |

### Audit trail (`GET /api/inspector/audit`)
| Column | Source | Display format | Notes |
|---|---|---|---|
| When | `createdAt` | As above | |
| Who | `actorId` | Name, `You`, or **Automatic release** | |
| What changed | `action`, `entityType`, `entityId` | A sentence: "Created contract “Website redesign”", "Locked funds on “Homepage design”", "Delivered work on …", "Approved and released …", "Asked for changes on …", "Raised a dispute on …", "Decided the dispute on …", "Took back the money from …", "Automatic release paid …" | Label map below; the entity is resolved to a title |
| Status change | `fromStatus`, `toStatus` | Two pills with an arrow: `Submitted → Released` (status pills, label plus icon) | Hidden for actions with no status change |

Audit action map: `CREATE_CONTRACT` created contract; `ACCEPT_CONTRACT` accepted contract; `ADD_MILESTONE` added a milestone to; `FUND` locked funds on; `CANCEL` cancelled; `SUBMIT` delivered work on; `APPROVE` approved and released; `REQUEST_CHANGES` asked for changes on; `OPEN_DISPUTE` raised a dispute on; `RESOLVE_DISPUTE` decided the dispute on; `RECLAIM` took back the money from; `AUTO_RELEASE` automatic release paid. Unknown actions fall back to a lower-cased, spaced version of the code, never the raw constant.

**Name resolution (no Java change):** the page builds a name book from `GET /api/contracts` (party names and contract titles for every role; Admin and Arbitrator get all contracts) and the signed-in user. Milestone titles come from the ledger rows (`milestoneTitle`) and, for audit rows that name a milestone not in the ledger, from a lazy, cached `GET /api/contracts/{id}`. An id that still cannot be resolved becomes a plain word ("a milestone", "another member"), never a number.

## Required Components
Existing: `panel`, `section-head`, `stat`, `data-table`, `table-wrap`, `clip`, `money`, `pill`, `btn--quiet`, `emptyState`, `skeleton`, `toast`.
New in Stage 3: `HealthBanner`, `FilterChips`, `Switch` (accounting columns), `Disclosure`, `formatWhen`, `NameBook`, `AnchorNav`, `OfflineStrip`, `DevRoleSwitcher`. Rows update **in place** (existing behaviour, kept).

## States

| # | State | What the user sees / can do |
|---|---|---|
| 1 | Ideal | **Admin:** green banner and two tiles reading 0, accounts with gateway, escrow and wallets, a money trail of real movements, an audit trail with sentences. **Client or freelancer:** explainer line, own wallet and escrow accounts, own movements, own audit rows. Updated stamp ticks every 3 s without any visual flash. |
| 2 | Empty | **Accounts:** "You have a wallet but no escrow accounts yet. An escrow account is created for each milestone." **Money trail:** "No money has moved yet. Lock a milestone to see the first entry." with a **Go to dashboard** button. **Audit trail:** "No activity yet. Every change you make is recorded here." Each is a dashed empty-state box under its heading. |
| 3 | Loading skeleton | First load only: three skeleton tables with the same column widths and row height as the real ones (6 rows each), the header stamp reads "Loading…". After the first load, polls never show a skeleton; the stamp text is the only thing that changes. |
| 4 | Extreme / messy data | The server returns every row each time (gap B5 is still open), so the page renders the **first 100 rows** per table with **Show 100 more**, and keeps the DOM stable between polls. Amounts up to `₹99,99,99,999.00` stay on one line (the table scrolls inside `table-wrap`, the Amount column is sticky on the right). Milestone titles of 160 characters clip with a full `title`. Names in non-Latin scripts and 80 characters wrap in Belongs to and Who. At 390 px each ledger row becomes a stacked card: What happened and Amount first, then When, then From → To. Text selection survives refresh. |
| 5 | Optimistic UI | N/A for data: the page is read-only. **Refresh now** shows the busy spinner and updates the stamp; the accounting-columns switch and filter chips apply instantly on the client and remember their position for the session. |
| 6 | Error / offline | A failed poll keeps the last data on screen and shows a strip under the header: "Could not refresh at 2:02:11 pm. Showing earlier data. Trying again." The 3-second poll continues and the strip clears on the first success; repeated failures do not stack toasts. Session expired: redirect to `/login`. Session changed in another tab (dev): the dev bar message from PRD section 11. |
| 7 | Role / permission | Arbitrator: redirected to the dashboard; the nav hides the link. Client and freelancer: only their own wallet, their milestones' escrow accounts and their own activity; no gateway row, no health banner, and the explainer says "You see your own wallet, your milestone escrows and your own activity. The administrator sees everything." Admin: everything, plus the health banner and tiles. No role-blocked button exists on this page because nothing here writes. |

## AI Patterns
N/A. No AI features.

## Human Copy Check
- [x] No IDs, raw enums, raw UTC, seed values or null/undefined shown (`User #3`, `#12 ESCROW`, `Milestone #2`, `RELEASE`, `CONTRACT #4`, `14:02:11 UTC` all replaced)
- [x] Every label is plain language; accounting columns are opt-in
- [x] The page never claims "books balance" without the health data to back it

## Test-pinned markers (must remain in the HTML)
`Live Ledger &amp; Audit Inspector`, `id="inspector-accounts-container"`, `id="inspector-ledger-container"`, `id="inspector-audit-container"`, `/js/inspector.js`. `inspector.js` may restructure its own markup.

## Open Questions
1. Performance (gap B5): if a database holds thousands of rows, the 100-row cap protects the DOM but not the 3-second download. A server-side `limit` would fix it but is a backend change, so it is left out of this pass.
2. For non-admin users, should the explainer name who the administrator is? Recommendation: no.
