# Landing page

> **v2.1 delta (2026-12-16, branch `feat/ui-v2.1-opus`).** Wins over everything below, including the Stage 5/6 note.
>
> - **Split hero.** Left: two-tone headline (strong sentence + muted sentence), sub-line, one solid button **Start a protected payment**, text link **See how it works**, small print. Right: the **interactive escrow example card**.
> - **Interactive escrow card (protected anchor).** Three step buttons, **1 Lock, 2 Deliver, 3 Release**, drive the stepper, the escrow and wallet balances, a three-node money track (Payment gateway, Escrow, Priya's wallet) and a money-flow badge. Values change instantly; only the marker on the track moves (transform). States: ideal (Lock selected on load), no-JS (Lock state rendered on the server; the step buttons still show but do nothing, so a noscript line says "Turn on JavaScript to step through the example."), reduced motion (marker jumps), extreme (₹ figures never wrap; card stacks under the copy below 1024 px), empty / error / optimistic / role: N/A, it is static example data with no request and no role.
> - **Video slot.** `video_src` set in `landing.jsp` adds a two-option switch (**Try the example** / **Watch the video**) above the card; the card stays the default. No switch while `video_src` is empty.
> - **Scroll reveal (supporting motion).** Every section after the hero fades in once with at most a 16 px rise (`IntersectionObserver`, opacity + translate). Visible without JS; reduced motion drops the rise.
> - **Structured footer (protected anchor).** Dark navy, four columns: brand + one-line summary, Product, How escrow works, Ledger proof; bottom row carries "Simulated payment gateway · Amounts in INR".

> **As built after Stages 5 and 6 (2026-12-16).** Where this note and the text below differ, this note wins.
>
> - Hero: eyebrow and headline span the full width; below them, the sub-line, the one solid button and the small print sit beside an example milestone card.
> - The video frame is rendered only when `video_src` is set. There is no visible "Launch video coming soon" box. To bring it back, include `media-frame.jspf` unconditionally in `landing.jsp`.
> - Removed: the separate example section, the money-position strip and the section eyebrows.
> - The three steps are a node, a verb and one sentence each.
> - Motion: one reveal on the hero (opacity and a 12 px rise, staggered). Under reduced motion it fades only.

**Route / entry point:** `GET /` (public). New `landing.jsp`. Today `/` redirects to `/login`; anonymous visitors will see this page instead (one-line `UiController.home` change, approved, PRD section 14 decision 2).
**Roles:** Everyone who is not signed in. A signed-in user is redirected to `/dashboard` as before, so the "Start" button is never shown to someone who already has an account.

Lenses applied: `obviously-awesome` (positioning in [`PRD.md`](../../PRD.md) section 4) and `storybrand-messaging` (SB7 in PRD section 5).

## Purpose
A first-time visitor understands in 5 seconds what Milestone Escrow is and who it is for, and takes one action: **Start a protected payment** (goes to Create account).

## Surface & Grammar
- **User:** freelancer or small-business client in India, deciding whether to trust a new payment tool. Also the examiner opening the project for the first time.
- **Environment:** laptop or phone, daylight or office light, possibly an offline projector. First visit, low patience.
- **Primary job:** get the point in 5 seconds, see how it works in 3 steps, decide.
- **Density:** low. One idea per section, generous space (`--space-16` to `--space-24` between sections).
- **Tone:** calm, plain, factual. No hype, no "revolutionary", no AI claims, no fake customers.
- **Motion level:** low. At most **one** signature motion on the whole page (a single hero reveal, Stage 5). Everything else is still. Reduced motion removes it.
- **Theme:** Light-Mode FinTech. Hero uses the same-hue blue wash (`--color-hero-from` to `--color-hero-to`). Pattern references: RazorpayX hero (`6:40`), Escrow+ panel (`6:76`), stats band (`6:88`).

## User Flow
1. Arrives from a link or search with no context.
2. Reads the headline and sub-line, sees the one solid button and the video frame.
3. Scrolls (or taps "See how it works") to the 3-step flow and the example milestone.
4. Presses **Start a protected payment**, lands on Create account (`/register`).
Exits and failure paths: "Sign in" in the header goes to `/login`; "See how the ledger proves it" in the proof section goes to `/login` first (the inspector needs an account); in the dev profile the role switcher signs in with one click.

## Wireframe (desktop 1440, top to bottom)

```
[Brand: Milestone Escrow]            How it works   Proof   FAQ         Sign in (quiet)
-------------------------------------------------------------------------------------
 FOR FREELANCERS AND CLIENTS (eyebrow)                 +---------------------------+
 Get paid for the work you finish.                     |  16:9 launch video frame  |
 Pay only for the work you get.                        |  "Launch video coming     |
 Sub-line (2 lines max)                                |   soon"                   |
 [ Start a protected payment ]  See how it works v     +---------------------------+
 Amounts in INR. Simulated payment gateway.
-------------------------------------------------------------------------------------
 THE PROBLEM          Two quiet cards: freelancer delivered then ghosted / client paid for nothing
-------------------------------------------------------------------------------------
 HOW IT WORKS         ( 1 Lock ) ----> ( 2 Deliver ) ----> ( 3 Release )
                      who + one sentence + "What happens next?" under each
-------------------------------------------------------------------------------------
 ONE MILESTONE, FOUR CLEAR STEPS  | tinted panel with an example milestone card + 4-step stepper
-------------------------------------------------------------------------------------
 PROOF STRIP          [ 50 -> 1 ] [ = 0 ] [ 1x ] [ Rs 0.01 ]   + "See how the ledger proves it"
-------------------------------------------------------------------------------------
 QUESTIONS            4 native disclosure rows
-------------------------------------------------------------------------------------
 CLOSING BAND         success line, failure line, [ Start a protected payment ]
-------------------------------------------------------------------------------------
 Footer: Simulated payment gateway · Amounts in INR · Times shown in your local time
```

Mobile (390): single column. Order: header (brand + Sign in) > eyebrow > headline > sub-line > **primary button (above the fold at 390x844)** > video frame (16:9, full width) > sections as above, the 3 steps as a vertical list with a connecting line on the left.

## Copy (final text; edit here, not in the JSP)

| Block | Text |
|---|---|
| Eyebrow | For freelancers and clients |
| H1 | Get paid for the work you finish. Pay only for the work you get. |
| Sub-line | The client locks the money before work starts. It is released when the work is approved. Both sides can see exactly where it is. |
| Primary button | Start a protected payment |
| Secondary link | See how it works |
| Hero small print | Amounts in INR. The payment gateway is simulated. |
| Problem heading | Someone always has to go first. |
| Problem card, freelancer | You delivered the work, then waited weeks for the invoice to be paid. |
| Problem card, client | You paid upfront and the work never arrived, or came back wrong. |
| Problem line | So you argue over chat screenshots, and nobody can prove where the money is. |
| Steps heading | How it works |
| Step 1 | **Lock.** The client locks the milestone amount in escrow. *Who:* Client. *What happens next?* The freelancer sees the money is safe and starts work. |
| Step 2 | **Deliver.** The freelancer uploads the work. *Who:* Freelancer. *What happens next?* The client has a review window to approve, ask for changes, or raise a dispute. |
| Step 3 | **Release.** The money moves to the freelancer. *Who:* Client approves, or the timer does, or an arbitrator decides. *What happens next?* Both sides get a receipt in the ledger. |
| Example eyebrow | One milestone, four clear steps |
| Example heading | Everyone sees the same progress. |
| Example bullets | The stepper shows where the milestone is. The next action is always the one solid button. If you do nothing, the screen says what will happen and when. |
| Example label | Example milestone · not a real contract (card eyebrow; the separate bottom tag was cut in v2.1) |
| Proof heading | Checked by tests, visible in the ledger |
| Proof tiles | **50 → 1** Fifty simultaneous approvals of one milestone pay out exactly once. **= 0** Every ledger transaction sums to zero, enforced by the database. **1×** A retried request has its effect once, so a double tap cannot charge twice. **₹0.01** Money is tracked in whole paise, never decimals. |
| Proof link | See how the ledger proves it |
| FAQ 1 | **What if we disagree?** Either side can raise a dispute. A neutral arbitrator reads the evidence and sends the full amount to one side. |
| FAQ 2 | **What if the client goes quiet?** After you deliver, the client has a review window set on the contract. If they do nothing, the money is released to you automatically. |
| FAQ 3 | **What if the freelancer never delivers?** Once the due date and a 48-hour grace period have passed, the client can take the money back. |
| FAQ 4 | **Is this real money?** No. The payment gateway is simulated. The rules, ledger and timers are real; the bank is not. |
| Stakes, failure | Without protection: weeks chasing an invoice, or paying for work that never arrives. |
| Stakes, success | With it: work delivered, money released, and a receipt both sides can read. |
| Closing button | Start a protected payment |
| Footer | Simulated payment gateway · Amounts in INR · Times shown in your local time |

The sample amount in the example card is `₹45,000.00` and the names are fictional ("Aarav Mehta pays Priya Nair for Homepage design"). The card is labelled Example. No other number appears that is not a verified claim.

## 3-step escrow flow (visual spec)

| Item | Spec |
|---|---|
| Layout | Desktop: three equal cards in one row joined by a 2 px line with arrow heads (`--color-step-line-todo`), cards on `--color-surface-1` with hairline. Mobile: vertical list, line on the left, 44 px node per step. |
| Node | 40 px circle with the step number; filled `--color-step-done` once the section is in view is **not** animated (static, all three filled). Verb is the heading. |
| Card content | Verb (H3), role tag chip (`Client`, `Freelancer`, `Client, timer or arbitrator`), one sentence, a muted "What happens next?" line. |
| Money position strip | Under the three cards, one line: `Client pays  →  Escrow  →  Freelancer's wallet` with the example amount (this matches the ledger: Fund goes gateway to escrow, Release goes escrow to the freelancer's wallet), each box a surface-2 chip, the active box (by step) outlined in brand. Static; labelled Example. |
| Mapping to the app | Lock = Pending to Funded. Deliver = Submitted. Release = Released. The 4-step stepper in the example panel shows the same words the app uses. |
| Accessibility | `<ol>` with `aria-label="How it works"`; each step has a text label, never colour alone. |

## Video frame placeholder (hero)

| Item | Spec |
|---|---|
| Element | `<figure data-video-slot>` inside the hero's right column (below the CTA on mobile). |
| Size | `aspect-ratio: 16 / 9`, full column width, `border-radius: var(--radius-media)`, so nothing shifts when the video arrives. |
| Look | `background: var(--color-media-bg)`, `1px dashed var(--color-media-border)`, centred muted caption **Launch video coming soon**. Text 5.41:1 or better. |
| No false affordance | No play icon, no pointer cursor, not focusable. It is not a button until a video exists. |
| Accessible name | `role="img"` and `aria-label="Placeholder for the Milestone Escrow launch video"`. |
| Future swap | When `data-video-src` is set, the figure renders `<video controls preload="metadata" poster="...">` with a caption track; never autoplay, never sound on load. The same box, the same ratio. |
| Offline | Local file only. No third-party embed in the default build. |

## Displayed Data
All content is static copy except the dev switcher.

| Field | Source | Display format (human copy) | Notes |
|---|---|---|---|
| Page copy | This file | As written above | Edit here first |
| Example milestone | Static fixture in the JSP | `Homepage design · Milestone 2 of 3 · ₹45,000.00 · Funded` | Labelled Example; tabular figures; Indian grouping |
| Dev role switcher | `isDevProfile` | `Sign in as  Client  Freelancer  Arbitrator  Admin` | Dev only, amber, absent in production |
| Year in footer | none | not shown | Avoids a stale year |

## Required Components
Stage 3 kit (new unless stated): `LandingHeader`, `Hero` (eyebrow, H1, sub-line, CTA, small print), `MediaFrame`, `ProblemCard`, `FlowSteps` (3-step), `MoneyPositionStrip`, `ExamplePanel` with `Stepper` (from the dashboard kit), `StatTile`, `Disclosure` (native `<details>`), `CtaBand`, `AppFooter` (existing, copy changes), `DevRoleSwitcher` (shared with all pages). Buttons: `btn--primary btn--lg` for the only solid button.

## States

| # | State | What the user sees / can do |
|---|---|---|
| 1 | Ideal | Full page as in the wireframe. One solid button in view at load on 1440x900 and 390x844. Header "Sign in" is a quiet button. |
| 2 | Empty | The only empty region is the video slot: the dashed frame says "Launch video coming soon". The 3-step flow directly under it gives the same story in text, so nothing is missing. No dead play button. |
| 3 | Loading skeleton | N/A for content: the page is server-rendered static HTML with OS fonts, so there is no data fetch and no font swap. The video frame reserves its 16:9 box, the stat tiles and cards have fixed minimum heights, so there is no layout shift if CSS arrives late. |
| 4 | Extreme / messy data | Width 320 px and 200% zoom: single column, no horizontal scroll, H1 wraps with `text-wrap: balance`, tap targets stay 44 px. Width 1920 px and up: content capped at 80rem, centred. Long example names wrap (`overflow-wrap: anywhere`). Large system fonts: cards grow, nothing clips. Print: header and CTA hidden, copy readable. |
| 5 | Optimistic UI | N/A for data. Links and buttons give instant press feedback (`scale 0.97`, 180 ms). The CTA is a link, so there is no in-flight state; the browser's own navigation indicator is the feedback. |
| 6 | Error / offline | Offline viva: nothing on the page needs the network (OS fonts, no remote images, `tokens.css` is local, Tailwind CDN failure falls back to `tailwind-fallback.js`). If CSS from the CDN is blocked, `tokens.css` alone keeps the page readable. Navigating to `/register` while offline shows the browser's own offline page; the landing page itself is unaffected. |
| 7 | Role / permission | Anonymous: this page. Signed in: redirect to `/dashboard` (so the "Start" button is never shown to an existing user). Dev profile: the amber "Sign in as" bar appears above the header. Production: the bar is not rendered and its script is not loaded. |

## AI Patterns
N/A. This product has no AI features, and the page makes no AI claims (the reference's "AI-native" positioning is rejected). `AI_UX_PATTERNS.md` does not apply.

## Accessibility and structure
One `<h1>`; landmarks `header`, `main`, `footer`; skip link; sections have headings; FAQ uses native `<details>` so it works without JS; visible focus ring (`--color-focus`); all text at 4.5:1 or better on its wash (verified: lowest 5.41:1); link text says where it goes ("See how it works", not "Click here"); `lang="en"`; `<title>` "Milestone Escrow: get paid for the work you finish"; meta description one sentence.

## Human Copy Check
- [x] No IDs, raw enums, raw UTC, seed values or null/undefined are shown to users (the example uses names, a title and `₹45,000.00`)
- [x] Every label is plain language (Lock, Deliver, Release, Funded; no `PENDING_FUNDING`)
- [x] No claim of real money, customers, testimonials, logos or volume; the gateway is stated as simulated

## Open Questions
1. Resolved: local `<video>` file, no autoplay, about 60 to 90 seconds, swapped in via `data-video-src` (PRD section 14 decision 5).
2. Should the header include a "For freelancers" and "For clients" split? Recommendation: no, one page serves both (Hick), revisit after the 5-second test.
