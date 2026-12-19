# Full-Application UI/UX, Copy and Technical Audit

**Date:** 19 December 2026
**Build:** `feat/react-fintech-ui` at `9179659`. The running server on port 8080 serves the same asset hashes as `static/app`.
**Scope:** read-only. No application source was changed.

Paths are relative to `frontend/src/` unless they start with another folder.

## Verdict

The desktop app is solid: no horizontal overflow on any page, no failed requests while signed in, and no uncaught page errors. Three things stop it from looking like a finished product:

1. **Phones are broken in the places that matter.** The receipt cannot be read or closed with its buttons, the contract header wraps to one word per line, and status pills spill out of their shapes.
2. **The app talks like its source code.** Hashes, SQL, HTTP codes, enum names and "whole paise, no floating point" appear on screens meant for clients and freelancers.
3. **Developer tools are in ten places.** A client sees a stress-test banner inside their own ledger page.

| Severity | Count | Meaning |
|---|---|---|
| P0 | 6 | Content is clipped, hidden or unusable |
| P1 | 61 | Visibly unpolished, misleading or leaking internals |
| P2 | 30 | Refinement |

## How this was checked

| Area | Coverage |
|---|---|
| Marketing and auth pages | All 6 routes at 1440x900 and 390x844 (fixed palette, no theme switch) |
| Workspace | 6 routes × 4 roles × 2 themes × 2 viewports = 96 captures. All were probed by script; a representative set was inspected by eye |
| Overlays | Film, Ctrl+K, receipt, deliverable drawer, dispute history drawer, confirm dialogs, new contract, add milestone, invite, upload, decide dispute, toasts |
| Method | chrome-devtools-mcp for the marketing and auth pages; scripted headless Chromium for the workspace sweep and overlays |

**Limits you should know about**

- The demo database has no submitted, disputed or unfunded milestone. Those states were produced by **faking API responses in the browser** and are marked *(mocked)*. Nothing was written to your database.
- Every write request except sign-in was intercepted. Success toasts for money actions were therefore not seen; the sign-in toast and the in-dialog error state were.
- Contrast was measured by script. Text over gradients was skipped, and known false positives on sliding segmented controls were removed.
- Read from code and not seen on screen: O-3 (hash after choosing a file), the CSV contents (Y-5) and G-3.
- Not tested: Safari, Firefox, a physical phone, screen readers, and the printed PDF output.

---

## 1. P0: Critical visual breaks

### P0-1. The receipt certificate is clipped and cannot be scrolled
- **Location:** `/app/contracts` and `/app/payments` → Receipt · `components/ui/dialog.tsx:64`, `pages/app/workspace/actions.tsx:793`
- **What's wrong:** the dialog is centred with no maximum height and no scroll. At 390x844 it is 1,434px tall and starts at y = -295, so the amount, the X, and both "Close" and "Print or save as PDF" (y = 1043–1087) are off screen. It also clips on desktop: at 1366x700 the top 68px, the X and both buttons are off screen. Only Escape or tapping the backdrop closes it.
- **Fix:** give `DialogContent` `max-h-[calc(100dvh-2rem)] overflow-y-auto`, with a sticky footer for the receipt. Change the row grid to `grid-cols-1 sm:grid-cols-[150px_1fr]`. Keep the print rules in `index.css:342` working.

### P0-2. Contract header collapses to one word per line on phones
- **Location:** `/app/contracts`, client at 390px · `pages/app/workspace/ContractsWorkspace.tsx:364-415`
- **What's wrong:** "Add milestone" and "Share invite" hold their width while the title column shrinks to about 56px. The title runs 12 lines and "with Priya Nair · started…" runs 8.
- **Fix:** stack the header below `sm` (`flex-col sm:flex-row`), title full width, actions in a row underneath.

### P0-3. Ledger pills spill outside their shape on phones
- **Location:** `/app/inspector`, Money trail at 390px · `components/status-pill.tsx:10`, table at `pages/app/Inspector.tsx:394-395`
- **What's wrong:** the pill has a fixed height (`h-6`) and can wrap. "Released to freelancer" becomes three lines drawn over the rows around it.
- **Fix:** add `whitespace-nowrap` to the pill. Below `md`, replace the 640px sideways-scrolling table with a stacked list like the one on Payments.

### P0-4. Inspector section headings are crushed on phones
- **Location:** `/app/inspector` at 390px · `pages/app/Inspector.tsx:316-323` and `384-391`
- **What's wrong:** "Every movement, newest first…" wraps to 7 lines in a 95px column beside the "Show accounting columns" switch. "Accounts & balances" does the same beside its filter.
- **Fix:** stack the heading and its control below `sm`.

### P0-5. The film modal hides its own controls on phones
- **Location:** `/app/` → Watch product film, scene 4 at 390px · `pages/site/FilmModal.tsx:94-111`, `148`
- **What's wrong:** the stacked receipt and chips overflow a fixed 4:5 frame with hidden overflow. The caption is cut and pause/restart are pushed out of view.
- **Fix:** let the frame grow on mobile (`min-h` instead of a fixed aspect), pin the caption and controls in a footer row, and shrink scene 4.

### P0-6. "Watch product film" covers the hero product preview on phones
- **Location:** `/app/` at 390px · `pages/site/Home.tsx:102-114`
- **What's wrong:** the floating pill sits on the preview's last row and hides its "Locked" status.
- **Fix:** put the button in the normal flow under the two main buttons on mobile; keep it floating from `md` up.

---

## 2. Landing page `/app/`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| L-1 | P1 | `pages/site/home/Bento.tsx:74-110` | A full card shows a live 64-character SHA-256 string, plus "Fingerprinting needs a secure context (https or localhost)". | Turn it into "Proof of delivery": file name, upload time and a "Verified · unchanged since upload" tick. No hex. |
| L-2 | P1 | `pages/site/home/ProductShowcase.tsx:104`, `117` | "Case #14" and "SHA-256 4c58a7f2…19e3a4c7" in the arbitration preview. | "Open dispute · ₹35,000.00 locked" and "Evidence · brand-v2.zip · Verified". |
| L-3 | P1 | `ProductShowcase.tsx:130-132`, `157` | Raw `FUND` / `RELEASE` and "Escrow #31". | "Locked" / "Released", and the milestone name. |
| L-4 | P1 | `ProductShowcase.tsx:143-160` | At 390px the cells cut to "Gate…", "Escro…", "Walle…" (47px available, 55–81px needed). | On mobile show two lines: action and amount, then "Gateway → Escrow". |
| L-5 | P1 | `ProductShowcase.tsx:77-83`, `250-253` | "41h 18m" and "Change requests used · 1 of 2" both wrap and collide at 390px. | Stack them; set `whitespace-nowrap` on the timer and pill. |
| L-6 | P1 | `home/Bento.tsx:60-64` | Slider captions touch: "Delivered30h since delivery · drag to fast-forward". | Add a gap, shorten to "30 h since delivery", move the drag hint below. |
| L-7 | P1 | `ProductShowcase.tsx:34`, `179-183`, `219-233` | A 7-second autoplay changes the accordion height, moving the page under the reader (5,425 → 5,452px measured). On phones the preview is far below the item tapped. | Reserve the tallest panel's height. On mobile, disable autoplay and show the preview inside the open item. |
| L-8 | P1 | `home/Bento.tsx:149-184` | "Floating point" versus "Whole paise" explains a programming detail to a freelancer. | "Exact to the paisa" with one plain split example. |
| L-9 | P1 | `home/SecurityBand.tsx:104`, `106`, `114` | "Row-level locks serialise them; the build tests it", "idempotency key", and a headline that claims rivals only trust the database. | "Fifty clicks, one payout. Duplicate approvals are ignored." Use a headline about this product only, such as "Every rupee accounted for." |
| L-10 | P1 | `ProductShowcase.tsx:19`, `139`, `165`; `Bento.tsx:67` | "Auto-Release SLA", "Σ ₹0.00", "Rows are append-only", "the scheduler releases". | "Automatic release", "Books balanced", "Records are never edited", "payment releases automatically". |
| L-11 | P2 | `Bento.tsx:129`; `FilmModal.tsx:36`, `61-65`, `108`; `EscrowSimulator.tsx:38` | Invented `ESC-7K2Q-91F` reference and more hashes. | Drop the hashes. Show "Receipt ready" instead of a code. |
| L-12 | P2 | `FilmModal.tsx:9`, `202` | Described to screen readers as "one-minute"; it runs 14.4 seconds and loops. | "A 15-second walk through…" |
| L-13 | P2 | `ProductShowcase.tsx`, `Bento.tsx` preview panels (min heights 420/300px) | Large empty areas under short content on desktop. | Lower the minimum heights or scale the content up. |

## 3. Header and footer (all marketing pages)

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| H-1 | P1 | `pages/site/SiteLayout.tsx:287-291`, `294` | "Milestone Escrow is an academic project" and "Built with Spring Boot, a double-entry ledger and React" on every page. | "Payments are simulated. Amounts are shown in rupees and no bank, card or UPI account is ever charged." Keep this honest notice, drop the stack line. |
| H-2 | P1 | `SiteLayout.tsx:239-245`, `248` | Footer columns "Verification" (Row-level locking) and "Demo & access". | "Trust & safety" and "Account"; rename the link "Duplicate-payment protection". |
| H-3 | P2 | `SiteLayout.tsx` footer links | 18px-high tap targets on phones; "Launch the workspace" and "Read how it works under the hood" on the landing page are 28px. | Pad to at least 44px on mobile. |

## 4. How it works `/app/how-it-works`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| W-1 | P1 | `pages/site/HowItWorksPage.tsx:154` | Public page advertises "Runs the concurrency stress demo" and "Fast-forwards deadlines in the dev build" as admin duties. | Remove both bullets. |
| W-2 | P1 | `HowItWorksPage.tsx:13`, `147`, `245`, `250` | "Fingerprinted with SHA-256", "This build uses a simulated payment gateway", "idempotency key and runs under row locks". | "Time-stamped and sealed", "Payments are simulated", "A repeat is ignored and only one payment is made." |
| W-3 | P1 | `HowItWorksPage.tsx:88-135` | On phones, seven state cards stack and the explanation sits below all of them, so tapping the first changes text off screen. | Expand the explanation inside the tapped card, or use a compact vertical timeline. |
| W-4 | P2 | `HowItWorksPage.tsx:165` | Role tabs wrap to two rows inside a fully rounded pill at 390px. | Horizontal scroll, or a 2×2 grid with a smaller radius. |
| W-5 | P2 | `pages/site/EscrowSimulator.tsx:84`, `138`, `176-178`, `202`, `208` | 10–11px labels, "Σ = ₹0.00", and "Payment gateway (Aar…" truncated at 390px. | 12px minimum, "Balanced", account name on its own line. |
| W-6 | P2 | `pages/site/parts.tsx:97`; titles at `HowItWorksPage.tsx:283`, `SecurityPage.tsx:274` | Hero titles break badly at 390px ("Three steps. / Nobody / has to trust"). | Tune the mobile size and wrapping; check the `.display` rule. |

## 5. Calculator `/app/calculator`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| K-1 | P2 | `pages/site/Calculator.tsx:128` | "Locked before milestone 2 starts · auto-releases 72 h after delivery" wraps to 3 lines per card at 390px. | Say the 72-hour rule once above the list. |
| K-2 | P2 | `pages/site/CalculatorPage.tsx:168` | Take-home amounts sit beside some plan names and below others at 390px, so rows do not compare. | Always put the amount on its own right-aligned line on mobile. |
| K-3 | P2 | `pages/site/CalculatorPage.tsx:122` | "Lock by 2 Jan · due 16 Jan" breaks mid-date. | `whitespace-nowrap` on each date. |
| K-4 | P2 | `Calculator.tsx:140` | "Payments in this build…" | "Payments are simulated." |

## 6. Security `/app/security`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| S-1 | P1 | `pages/site/SecurityPage.tsx:84-93` | Raw SQL (`SELECT … FOR UPDATE`), "strict ascending id order", "an aspect retries the whole transaction". | Replace with a plain three-step visual: first click wins, the rest wait, then get the same answer. |
| S-2 | P1 | `SecurityPage.tsx:183-185`, `197-199` | `POST /milestones/31/approve`, `Idempotency-Key: 7c1e…a90b`, `409 · IDEMPOTENCY_CONFLICT`. | Three outcomes: "Paid ₹35,000", "Same request again: nothing moves", "Different request: refused". |
| S-3 | P1 | `SecurityPage.tsx:107-110`, `142`, `152-156` | `FUND`, "Escrow · M-31", "Σ debits". Accounts also truncate to "−Gate…" / "+Escr…" at 390px. | "Locked", the milestone name, "Total out / Total in"; stack the rows on mobile. |
| S-4 | P1 | `SecurityPage.tsx:211-214`, `222`, `234` | `PENDING_FUNDING → FUNDED`; "An aspect wraps each service action". | "Pending → Funded"; "Every change is recorded with who and when." |
| S-5 | P1 | `SecurityPage.tsx:73`, `252` | "the backend's concurrency stress test proves on every build"; "fire ten concurrent approvals". | Remove, or "Illustration of how duplicate approvals are handled." |

If you need the engineering detail for evaluation, move it to `architecture.md` or the README rather than deleting it.

## 7. Sign in and register `/app/login`, `/app/register`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| A-1 | P1 | `pages/auth/AuthPage.tsx:282`; `components/dev-role-switcher.tsx:86-112` | The right home for dev sign-in, but it shouts "DEV ONLY · ONE-CLICK SIGN IN" in a dashed yellow box as heavy as the form. It is also on the register page. | One neutral panel on the login page only: "Explore with a demo account". Keep it limited to the dev profile. |
| A-2 | P2 | `dev-role-switcher.tsx:86-112` | "Rohan Kulk…" and "Platform A…" truncate at 390px. | Smaller avatar, or let names wrap. |
| A-3 | P2 | `AuthPage.tsx:145`, `162` | "A double-entry ledger and audit trail"; footer note contrast is 3.73:1 (4.5 needed). | "Every movement is recorded and traceable."; use `text-slate-400`. |
| A-4 | P2 | `AuthPage.tsx:165-170` | Dark site → light form → dark workspace: two theme flashes on sign-in. The inactive tab text is 4.21:1. | Make the form panel follow the saved workspace theme; darken the inactive tab. |

Field-level validation on both forms is clear and works well.

## 8. Workspace shell

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| N-1 | P1 | `pages/app/AppShell.tsx:137-149`; lazy imports `App.tsx:10-19` | The first visit to each module blanks the page and shows a lone spinner. `Suspense` sits outside the page transition and nothing is preloaded. Blank for about 270–375ms on a throttled connection, on all five modules tested. | Preload module chunks when the browser is idle and on nav hover or focus. Put `Suspense` inside the transition with a page-shaped skeleton. |
| N-2 | P1 | `AppShell.tsx:450`, values at `456`, `475`, `497`, `517`, `538`; keywords `321-328` | Ctrl+K returns unrelated results. See the box below. | Custom `filter` that needs each typed word to start a word in the item. Pass synonyms through cmdk `keywords`, remove ids, weight titles above parent contract names. |
| N-3 | P1 | `AppShell.tsx:67` | Error screen: "Check that the Spring Boot app is running". | "We can't reach the server. Check your connection and try again." |
| N-4 | P1 | `components/ui/sonner.tsx:26-30`; `main.tsx:23` | Toasts use the system font, not Inter. On phones the toast covers about 90px of content at the bottom. | Set `fontFamily: inherit`. Use top-centre on mobile and shorten the duration. |
| N-5 | P1 | `AppShell.tsx:202`, `268-277`; `ContractsPage.tsx:75-84`; `ContractsWorkspace.tsx:410-414` | On Contracts, "New contract" appears twice and the invite action three times. | Keep "New contract" in the top bar and "Share invite" in the contract panel. |
| N-6 | P1 | Navigation for arbitrators, `AppShell.tsx:321-328` | Payments and Ledger Inspector lead to dead ends saying arbitrators don't hold money. | Hide both for arbitrators; keep the existing message for direct links. |
| N-7 | P2 | `AppShell.tsx:392-395` and top-bar action | The white count on the indigo "Decision queue" button is 3.32:1 at 11px. A "0" badge adds nothing. | Solid white badge with dark text; hide at zero. |

> **Why "receipts" finds the wrong things.** There is no custom filter, so cmdk accepts any item whose long search string contains the letters r-e-c-e-i-p-t-s in order, even far apart.
>
> | Typed | Irrelevant results seen |
> |---|---|
> | `receipts` | Settings, "High-fidelity wireframes…" |
> | `settings` | All seven milestones |
> | `dispute` | Ledger Inspector |
> | `release` | Payments, Ledger Inspector, the contract, "Stress demo milestone", "High-fidelity wireframes…" |
> | `theme` | Home page, three milestones, the dev account "Aarav Mehta" |

## 9. Overview `/app/dashboard`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| D-1 | P1 | `pages/app/Dashboard.tsx:74-117`, `130` | **False statement.** The arbitrator sees "No disputes have been opened." while Disputes shows 2 decided cases. This feed reads only the open queue. | "No open disputes right now", or load decided cases as the Disputes page already does. |
| D-2 | P1 | `pages/app/Insights.tsx:278-319` | One ₹1.23 crore milestone sets the axis, so ₹9,226.50 of money out is a flat green line on zero. The curve also slopes between days, suggesting gradual funding. | Plot "Held" as a step line and money in/out separately with its own scale. Don't hide or alter real values. |
| D-3 | P1 | `Insights.tsx:186-202` | Released (₹5,526.50) and Refunded (₹3,700) are about 0.04% and 0.03% of the bar, so they are invisible. | Minimum visible width for any non-zero part, plus the percentage in the legend ("<1%"). |
| D-4 | P1 | `Insights.tsx:182` | At 390px "Escrow status" and "₹1,23,54,904.50 across all milestones" touch with no gap. | Stack below `sm`. |
| D-5 | P1 | `Dashboard.tsx:214-224` | Too much stacked: 3 tiles, chart with 3 more figures, status bar, 2 lists, second chart. The held amount appears four times, including the sidebar. | Remove the repeated figures from the chart card. Leave the "Escrow activity" chart to the Inspector, where it already exists. |
| D-6 | P2 | `Insights.tsx:28` | Admin and arbitrator tile "Released / Refunded" shows only the released amount. | Title it "Released". |
| D-7 | P2 | `Dashboard.tsx:56-74` | "Needs your action" stretches to match its neighbour, leaving most of the card empty; its milestone name truncates (260 of 1,009px). | Let the card size to its content; allow two lines. |

## 10. Contracts `/app/contracts`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| C-1 | P1 | `ContractsWorkspace.tsx:292-344` | Each milestone stacks title, pill, description, date, amount, stepper, hint, file and buttons. Seven milestones make 2,800px on desktop and 4,139px on a phone. | Collapse finished milestones to one line (name, pill, amount, Receipt). Expand only those in progress. |
| C-2 | P1 | `ContractsWorkspace.tsx:355-358` | Progress shows **0%** after ₹5,526.50 has been released, because it rounds down. It also counts refunded milestones, so such a contract can never reach 100%. | Exclude refunded value, show "<1%" for small amounts, and add "5 of 7 milestones closed". |
| C-3 | P1 | `lib/domain.ts:151`, `156` | **Stale instruction.** On 19 December the freelancer is told "Upload your work before 13 Dec"; others see "Waiting… due 13 Dec". | After the due date: "This was due on 13 Dec. Upload now; the client can reclaim the money." Server rules are unchanged. |
| C-4 | P1 | `ContractsWorkspace.tsx:292-312` | At 390px the amount squeezes the text: a title runs 7 lines and a description 7 lines at 114px. | Put the amount under the title on mobile and let text use the full width. |
| C-5 | P1 | `ContractsWorkspace.tsx:193-214` | Admin cards carry "Fast-forward review" and "Fast-forward due date" with "Dev only." copy. | Move to one demo-tools panel (section 14). |
| C-6 | P2 | `components/stepper.tsx:63-65` | Released milestones have green dots joined by indigo lines. The current step number is 3.75:1 in dark mode. | Colour the line to match the finished state; lighten the number. |
| C-7 | P2 | `ContractsWorkspace.tsx:483`, `535` | Sidebar + 300px list + detail is tight, and the list title always truncates, even with one contract. | Allow two lines; hide the list when there is only one contract. |
| C-8 | P2 | `ContractsPage.tsx:18-23`, `89` | No "Cancelled" filter although the status exists. The tabs wrap to two rows at 390px. | Add the filter; scroll the tabs sideways on mobile. |

## 11. Payments and receipts `/app/payments`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| Y-1 | P1 | `pages/app/PaymentsPage.tsx:97`, `116-119` | Admin at 1440px: "All member wallets" and "INR · simulated" both wrap, making the first tile's amount sit lower than the others. | "Member wallets"; move "Simulated" beside the page title. |
| Y-2 | P1 | `PaymentsPage.tsx:241`, `251` | Columns don't line up. Every row is its own grid with an `auto` amount column, so Route and Date shift with the length of each amount. | Give the amount column a fixed width such as `9rem`, or use a real table. |
| Y-3 | P1 | `PaymentsPage.tsx:257-264` | Every row repeats the same long contract name and truncates it (143px shown of 658 on a phone). | Show the contract name only when there is more than one; move it to a tooltip otherwise. |
| Y-4 | P1 | `PaymentsPage.tsx:175`, `217`, `260` | "Search milestone, contract or #id", and database ids (`#12`) on rows. | "Search milestone or contract"; remove the id from rows. |
| Y-5 | P1 | `PaymentsPage.tsx:68-71` | The CSV has the database transaction id, a raw `FUND`/`RELEASE` type and a duplicate "Date (ISO)" column. | Date, Type (plain words), Milestone, Contract, From, To, Amount. |
| Y-6 | P1 | `PaymentsPage.tsx:330`, `345`; `lib/domain.ts:215-223` | Codes such as `ESC-1QZL-K1M` on every card. They are computed in the browser, and the server cannot look them up. | Remove from cards. On the certificate, keep one only if it is labelled "Receipt reference". |
| Y-7 | P2 | `PaymentsPage.tsx:120-121`, `350` | Amounts and notes can truncate with no way to see the rest. | Never truncate money; scale the font down instead. |
| Y-8 | P2 | Refund rows, `PaymentsPage.tsx:251-264` | A refund received shows a red icon beside a green "+₹2,200.00". | Use one neutral or positive colour for money arriving in your wallet. |

## 12. Disputes `/app/disputes`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| X-1 | P1 | `pages/app/DisputesPage.tsx:64-82`, `155-164` | Full 64-character hash with a Copy button and "A downloaded copy that hashes differently is not the delivered file" *(mocked)*. | "Original file, unchanged since upload". Put the code behind a "Technical details" toggle for the arbitrator. |
| X-2 | P2 | `DisputesPage.tsx:146` | `application/octet-stream` shown as the file type; at 390px it wraps to four lines *(mocked)*. | Show the extension ("FIG file · 4.60 MB"). |
| X-3 | P1 | `workspace/actions.tsx:613` | The decision dialog opens with **Release** already selected for an irreversible decision *(mocked)*. | Start with nothing selected; enable the button after a choice and a reason. |

## 13. Ledger Inspector `/app/inspector`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| I-1 | P1 | `Inspector.tsx:155-293`, `660-671` (`216`, `223`, `233`) | Clients, not only admins, see "DEV ONLY · CONCURRENCY STRESS DEMO", "Fire 10 approvals at the same instant" and "the seeded client". | Remove from this page (section 14). |
| I-2 | P1 | `Inspector.tsx:672`, `338`, `550` | Two squeezed columns, each with its own scroll area. Audit rows break unevenly: some pills sit beside the text, others wrap under it. | Use tabs (Accounts, Money trail, Audit) at full width, with one fixed column layout and page scrolling. |
| I-3 | P1 | `Inspector.tsx:621-623` | The arbitrator button "Open the dispute queue" goes to `/dashboard`. | Link to `/disputes`. Also give this view a page title, as Payments has. |
| I-4 | P1 | `Inspector.tsx:105-106`, `401-402`, `534` | "Balance drift" shows a count of accounts, not an amount. "Debit (money out of)" and "Live · every 3 s" are internal wording. | "Accounts that don't match", "From / To", "Live". |
| I-5 | P2 | `Inspector.tsx:338-351` | Six ₹0.00 escrow accounts bury the one that holds money. On phones names cut to "Escrow · High-…". | Show accounts with money first, behind a "Show empty accounts" toggle. |

## 14. Developer tooling: every place it appears

| # | Where | Location |
|---|---|---|
| 1 | Site header "DEV Sign in as" | `pages/site/SiteLayout.tsx:100` |
| 2 | Site mobile menu | `pages/site/SiteLayout.tsx:161-165` |
| 3 | Sidebar "DEV Viewing as…" | `pages/app/AppShell.tsx:410` |
| 4 | Ctrl+K "Dev · switch role" | `pages/app/AppShell.tsx:533-545` |
| 5 | Settings "Developer mode" | `pages/app/SettingsPage.tsx:142-179`, `231-235` |
| 6 | Inspector stress-demo banner | `pages/app/Inspector.tsx:155-293`, `660-671` |
| 7 | Admin "Fast-forward" buttons | `pages/app/workspace/ContractsWorkspace.tsx:193-214` |
| 8 | Audit label "Fast-forwarded a deadline (dev)" | `lib/domain.ts:69` |
| 9 | Login and register panel | `pages/auth/AuthPage.tsx:282` |
| 10 | Admin bullets on How it works | `pages/site/HowItWorksPage.tsx:154` |

The shared component is `components/dev-role-switcher.tsx`. Its `bar` variant (`49-82`) is unused and can go.

**V-1 (P1): recommended consolidation**

- **Login page** keeps the only role switcher (item 9, restyled as in A-1). Remove items 1–5 and 10.
- **One subtle footer link, "Demo tools"**, shown only in the dev profile, opens a small panel holding the stress demo and fast-forward (items 6 and 7). Both need a signed-in session, so this link must also be reachable from the workspace, for example at the bottom of Settings.
- The trade-off: switching roles during a live demo becomes sign out, then click. That is two steps instead of one.
- The audit label (item 8) becomes "Deadline moved forward (demo)". It describes a real record, so it should stay visible.

## 15. Settings `/app/settings`

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| T-1 | P1 | `pages/app/SettingsPage.tsx:217-219` | "Member ID #3" is a database id. | Remove, or show "Member since" only if the API already provides it. |
| T-2 | P1 | `SettingsPage.tsx:125-132` | "INR · ₹ (whole paise, no floating point)", "Asia/Calcutta · Local time". | "Indian rupee (₹)" and "India Standard Time (GMT+5:30)". |
| T-3 | P1 | `SettingsPage.tsx:223` | Claims "Both themes keep WCAG AA contrast". That is not true today (section 17). | "Choose how the workspace looks." |
| T-4 | P2 | `SettingsPage.tsx:128-133` | The whole section is read-only, so it isn't really settings. The ₹1,23,45,678.00 sample looks like a balance. | Shorten to one line; use a small sample such as ₹1,250.00. |

## 16. Overlays

P0-1 (receipt) and X-3 (preselected decision) are covered above.

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| O-1 | P1 | `workspace/actions.tsx:846-847` | The receipt prints the raw hash, and "Debit Escrow −₹2,500.00 · Credit Freelancer wallet +₹2,500.00 · Σ ₹0.00". | "File verified at upload" and "Escrow → Priya Nair's wallet". |
| O-2 | P1 | `actions.tsx:897-903`, `924-925` | The deliverable drawer shows the full hash and `text/plain`. | Same treatment as X-1 and X-2. |
| O-3 | P1 | `actions.tsx:520-524` | The upload dialog shows the hash after choosing a file. | "Sealed. We'll know if this file ever changes." |
| O-4 | P1 | `actions.tsx:762`; content `724-733` | The invite says "Nothing private, no amounts you haven't agreed" above every milestone amount. | "Includes milestone names, amounts and due dates. Check before you send." |

The confirm, lock, approve, reclaim, upload, new-contract and add-milestone dialogs fit both viewports and explain the consequences well. In-dialog errors keep the user in place.

## 17. Contrast and theme parity

Layout and colour meaning match between Obsidian Dark and Alabaster Light on every page checked. These measured values miss the 4.5:1 target:

| ID | Sev | Element | Ratio | Location |
|---|---|---|---|---|
| R-1 | P1 | Selected review window "72 h" | 3.20 dark, 4.15 light | `workspace/actions.tsx:327` |
| R-2 | P1 | "Approve & release" in its dialog (white on emerald) | 3.65 | `workspace/actions.tsx:262`; same colour at `ContractsWorkspace.tsx:234` |
| R-3 | P1 | "Reclaim to my wallet" | 3.82 light, 4.27 dark | `components/ui/button.tsx:19` |
| R-4 | P2 | Evidence download link in the decision dialog, dark *(mocked)* | 3.36 | `workspace/actions.tsx:685` |

Also see A-3, A-4, C-6 and N-7. `text-[10px]` / `text-[11px]` is used on 30 lines across `pages/app` and `components`; 12px should be the minimum for anything a user must read.

## 18. Technical and data

| ID | Sev | Location | What's wrong | Recommended fix |
|---|---|---|---|---|
| G-1 | P1 | Demo database (not code) | "Step 3 QA milestone", "Stress demo milestone", `qa-deliverable.txt`, `work.txt` and a ₹1,23,45,678 milestone dominate every screen. They came from earlier testing, not the seeder. | Recreate the local demo database and add one realistic contract through the normal UI (₹15,000–₹60,000 milestones). **This erases the current demo data, so it needs your go-ahead.** Don't hide rows in the UI. |
| G-2 | P2 | `lib/session-context.tsx:38`; `lib/api.ts:471` | Every signed-out page load logs a 401 for `/api/auth/me`. Expected, but it looks like a bug in the console. | Skip the check on marketing pages when no earlier session is remembered locally. The status code itself is server behaviour and stays. |
| G-3 | P2 | `lib/dev.ts:29-35` | Dev mode is detected by requesting `/dev/ui-kit`. Outside the dev profile this should log a 404 too (read from code, not run). | Probe only on the login page after V-1. |
| G-4 | P2 | `App.tsx:51` | Unknown addresses silently redirect to the home page. | Small "Page not found" screen with a link back. |
| G-5 | P2 | Bundle | Main bundle 703 KB and charts 424 KB (uncompressed). `plus-jakarta-sans-var.woff2` (37 KB) ships but is never used. | Remove the font; split film and simulator code out of the main bundle. |

**Dead links:** none found. One link goes to the wrong page (I-3).

---

## 19. Fix checklist for approval

Each batch can ship on its own. All changes are in `frontend/src`, followed by rebuilding `static/app`. No Java, ledger or test edits, and no invented features.

Status: Batches 1 to 4 shipped in Wave 1 (`772544c`). Batches 5 to 7 and G-1 shipped in Wave 2.

### Batch 1: Broken screens (P0)
- [x] P0-1 Receipt and all dialogs scroll and keep their buttons reachable
- [x] P0-2 Contract header stacks on phones
- [x] P0-3 Status pills never wrap; money trail becomes a list on phones
- [x] P0-4 Inspector headings stack on phones
- [x] P0-5 Film controls stay visible on phones
- [x] P0-6 Film button no longer covers the hero preview

### Batch 2: Wrong or misleading (P1, plus D-6)
- [x] D-1 Arbitrator "No disputes have been opened"
- [x] C-2 Progress stuck at 0% · C-3 Past due dates in instructions
- [x] I-3 Dispute-queue link · X-3 No preselected decision
- [x] O-4 Invite wording · T-3 WCAG claim · D-6 Tile title

### Batch 3: Developer tooling (P1)
- [x] V-1 Consolidate all ten places, with A-1, C-5, I-1 and W-1

### Batch 4: Plain language, no hashes, ids or enums (P1, plus related P2 wording)
- [x] Landing: L-1, L-2, L-3, L-8, L-9, L-10, L-11
- [x] Site pages: H-1, H-2, W-2, S-1 to S-5, K-4, A-3
- [x] Workspace: N-3, Y-4, Y-5, Y-6, X-1, X-2, I-4, T-1, T-2, O-1, O-2, O-3

### Batch 5: Flow and search (P1)
- [x] N-1 Preload modules, replace the blank spinner with skeletons
- [x] N-2 Ctrl+K filter
- [x] N-4 Toasts · N-5 Duplicate buttons · N-6 Arbitrator navigation

### Batch 6: Density, charts and alignment (P1)
- [x] C-1, C-4 Compact milestone cards
- [x] D-2, D-3, D-4, D-5 Chart scale, status bar and dashboard stacking
- [x] Y-1, Y-2, Y-3 Payments tiles, columns and repeated names
- [x] I-2 Inspector tabs
- [x] L-4, L-5, L-6, L-7, W-3 Mobile marketing layouts
- [x] R-1, R-2, R-3 Contrast

### Batch 7: Refinement (P2)
- [x] L-12, L-13, H-3, W-4 to W-6, K-1 to K-3, A-2, A-4, N-7, D-7, C-6 to C-8, Y-7, Y-8, I-5, T-4, R-4, G-2 to G-5

### Decisions needed from you
- [x] **Demo data (G-1):** may the local demo database be wiped and refilled with realistic data?
- [x] **Role switching (V-1):** is losing the one-click switch inside the workspace acceptable for your demo?
- [x] **Security page (S-1 to S-5):** rewrite fully in plain language, or keep a collapsed "For engineers" section for evaluators?
