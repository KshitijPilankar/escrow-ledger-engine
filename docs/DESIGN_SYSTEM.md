# Design system: Light-Mode FinTech (Stage 2 lock)

Grammar and rationale: [`DESIGN_BRIEF.md`](../DESIGN_BRIEF.md). References and measurements: [`DESIGN_REFS.md`](DESIGN_REFS.md). Single source of truth for values: [`tokens.css`](../src/main/resources/static/css/tokens.css). Screen specs: [`docs/screens/`](screens/).

**Theme: light only.** The earlier dark theme is retired (it stays in git history). Do not add `dark:` variants or a theme toggle.

## Rules

1. **Zero raw colour downstream.** Components, JSPs and JS use semantic tokens (`var(--color-surface-1)`) only. Hex and `rgb()` appear only in the primitive block of `tokens.css`. Tailwind `slate-*`, `gray-*` and arbitrary `[#hex]` values are banned.
2. **Primitives are private.** Never reference `--ink-*`, `--brand-*`, `--green-*`, `--red-*`, `--amber-*`, `--violet-*` or `--teal-*` outside `tokens.css`. If you need a new meaning, add a semantic token.
3. **One job per colour.**
   | Colour | Job | Never used for |
   |---|---|---|
   | Brand blue | Navigation, links, focus, primary action, progress in the stepper | Money, status of failure |
   | Green | A button that moves money (`btn--settle`), positive money, Released | Decoration |
   | Red | Destructive or contested action, negative money, Disputed | Generic emphasis |
   | Amber | Waiting, and "demo only" chrome | Warnings about money |
   | Violet | Submitted (work delivered, awaiting review) | Anything else |
   | Teal | Refunded | Anything else |
   | Ink | Text, borders, surfaces, Cancelled and Draft | Status of success or failure |
4. **One solid button per action group.** `btn--primary` (go or create), `btn--settle` (money moves), or `btn--danger` (destructive or contested). Everything else is `btn--quiet` or `btn--neutral`.
5. **Colour is never the only signal.** Status always renders label, icon and colour via `EscrowApi.statusBadge(status)`. Signed money carries `+` or `-`. Stepper steps carry a number or tick.
6. **Figures are tabular.** `font-variant-numeric` is set through `--numeric-figures`. Use `.money` for a figure, `.tabular` for counters and timers, `td.num` for columns. Money is Indian-grouped INR with two decimals (`₹1,23,45,678.00`), right-aligned in columns, never truncated or wrapped.
7. **Hairlines first, shadows last.** Cards use `1px var(--color-border)` plus a 3-tier surface change. Shadow tokens are for floating layers only (`--shadow-floating` menus and toasts, `--shadow-overlay` dialog and drawer). `--shadow-card` is allowed on the sticky nav and on marketing cards, not on every panel.
8. **Motion is tokens only** (180 to 240 ms, ease-out, press scale 0.97, transform and opacity only). Nothing animates on polled refreshes. Marketing allows one signature motion on `/`. See Stage 5.
9. **Human Copy Rule** applies to every token consumer. No `User #3`, `ID 2`, raw `UTC`, raw enums, `Seed`, `null`.

## Hierarchy (Refactoring UI audit)

Read in grayscale first; colour only confirms.

| Level | Treatment | Token |
|---|---|---|
| Primary: the one thing on the screen | Largest size or strongest ink, never both with heavy weight | `--text-money-lg`, `--color-text-strong` |
| Secondary: supporting facts | Normal size, body ink | `--color-text` |
| Tertiary: labels, metadata, units | Smaller and `--color-text-muted` (4.98:1 or better on every surface) | `--text-xs` to `--text-sm` |
| Action | One solid button; others quiet | `btn--*` |

Labels sit above values and are de-emphasised; values carry the weight. Table headers are muted and small; cells are body ink.

## Scales

| Scale | Values | Token names |
|---|---|---|
| Space (4 px base) | 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 | `--space-1` to `--space-6`, `--space-8`, `--space-10`, `--space-12`, `--space-16`, `--space-20`, `--space-24` |
| Group rule | Space between groups is at least 1.5x the space inside a group | |
| Type | 12, 14, 16, 18, 20, 24, 28 (money), 32, display clamp 36 to 56 | `--text-xs` to `--text-3xl`, `--text-money-lg`, `--text-display` |
| Line height | Display 1.1, headings 1.2, body 1.5 | `--leading-display`, `--leading-heading`, `--leading-body` |
| Tracking | Display and page titles `-0.02em` | `--tracking-display` |
| Measure | Body copy 65ch at most; forms 28 to 32rem | `--measure-body` |
| Radius (concentric) | chip 6, control 10, panel 16, media 20, pill 999. Inner radius = outer radius minus padding, floor 0 | `--radius-*` |
| Elevation | none (hairline), card, floating, overlay | `--shadow-*` |
| Tap target | 44 px minimum; money-moving buttons use `btn--lg` | `--target-min` |

Fonts (v2.1): bundled OFL `.woff2` in `static/fonts/`, so the offline viva still gets them. `--font-display` is Plus Jakarta Sans (500–800) for headlines, page titles, KPI and large ₹ figures; `--font-ui` is Inter (400–700, opsz pinned at 14) for everything else; each falls back to a metric-matched Arial face (`size-adjust`, ascent, descent overrides) so the swap does not shift layout. Both are subset to latin + latin-ext and carry ₹ (U+20B9); Red Hat was rejected because it has no ₹ glyph. `--font-figures` (monospace) only for hashes. Licences in `static/fonts/OFL.txt`.

## Surfaces (canvas + 3 tiers)

| Token | Value | Used for |
|---|---|---|
| `--color-canvas` | `#f6f9fc` | Page background |
| `--color-surface-1` | `#ffffff` | Cards, panels, nav, dialogs |
| `--color-surface-2` | `#eef2f8` | Nested region (a milestone in a contract), table header, hover row, skeleton |
| `--color-surface-3` | `#e3e9f2` | Selected, pressed, toast, segmented thumb |

Landing only: `--color-hero-from` to `--color-hero-to` (same-hue blue wash, no purple), `--color-band` (stat band), `--color-media-bg` and `--color-media-border` (video frame placeholder).

## Semantic token map (what to consume)

| Need | Token |
|---|---|
| Text | `--color-text-strong`, `--color-text`, `--color-text-muted` |
| Links | `--color-link`, `--color-link-hover` |
| Primary action | `--color-action-primary`, `-hover`, `-pressed`; text `--color-action-fg` |
| Money-moving action | `--color-action-settle`, `-hover`, `-pressed` |
| Destructive action | `--color-action-danger`, `-hover`, `-pressed` |
| Neutral action | `--color-action-neutral`, `-hover`, `-pressed` |
| Focus ring | `--color-focus` (2 px, 2 px offset, never removed) |
| Borders | `--color-border` (hairline), `--color-border-strong`, `--color-border-control` (3:1 for inputs) |
| Money | `--color-money-in`, `--color-money-out` (always with `+` or `-`) |
| Status | `--status-<state>-fg`, `-bg`, `-border` for 7 milestone and 4 contract states |
| Stepper | `--color-step-done`, `-done-fg`, `-current`, `-todo`, `-line-done`, `-line-todo`, `-final`, `-final-fg`, `-branch-fg` |
| Dev-only chrome | `--color-dev-bg`, `-fg`, `-border`, `-active-bg`, `-active-fg` |
| Brand tint | `--color-brand-tint`, `--color-brand-tint-strong`, `--color-brand-ink` (eyebrows, tags, selected radio cards) |

## Component rules (existing primitives, restyled in Stage 3)

| Primitive | Rule |
|---|---|
| Panel | Surface-1, hairline, radius-panel, no shadow |
| Nested region | Surface-2, hairline, radius-control (concentric inside a panel) |
| Button | Radius-control, 36 px high (44 px on phones and `btn--lg`), label is verb plus noun ("Fund ₹45,000.00") |
| Input | Surface-1 fill, `--color-border-control` border, 44 px, label above, hint below, error replaces hint |
| Pill | Radius-chip, 1px border, label plus 12 px icon; Cancelled is dashed |
| Table | Muted small headers, hairline row rules, numbers right-aligned and tabular, header sticky inside scroll wrappers |
| Dialog | Centred on desktop, bottom sheet at 390 px, `--shadow-overlay`, states amount, recipient and "What happens next" |
| Toast | `--shadow-floating`, says what happened in plain words |
| Empty state | Dashed hairline, says why it is empty, one next action |
| Stepper | Four steps, horizontal at 640 px and up, vertical list at 390 px; see `docs/screens/dashboard.md` |
| Dev role switcher | Amber chrome, labelled DEV ONLY, absent when `isDevProfile` is false |

## Every data component ships these states

Ideal, empty (with next action), loading skeleton, messy data (long names, huge amounts, 100+ rows), pending or optimistic, error with retry (input preserved), role-blocked (disabled with a reason, never a dead button). Per-screen versions are in `docs/screens/`.

## Primitives (JS)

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

Preset dialogs call the API themselves and resolve `{ confirmed }`; the caller only refreshes its data. Built in Stage 3: `EscrowUi.stepper` / `stepperHtml`, `nextCue`, `contractProgressHtml`, `statTileHtml`, `healthBanner`, `filterChips`, `switchControl`, `disclosureHtml`, `radioCard`, `initMediaFrames`, session guard (`showSessionChanged`, `publishSession`) and offline bar in `ui.js`; `EscrowApi.formatWhen` (local, human), `EscrowApi.nameBook` (id to name, never a raw id) in `api.js`; fragments `password-field`, `media-frame`, `flow-steps`, `dev-role-switcher` (dev profile only); component CSS in `static/css/components.css`. Every primitive is shown in every state at `/dev/ui-kit`.

## Request behaviour (`api.js`)

- An identical write already in flight is joined, not resent.
- A dialog keeps one `Idempotency-Key` while its values are unchanged, so retry is safe.
- A lost connection becomes `NETWORK_ERROR` with a plain message.
- A 401 on a signed-in page redirects to `/login`.

## Contrast (computed from `tokens.css`, 88 pairs, 0 failures)

Reproduce with `python docs/tools/check_contrast.py` (standard library only; exits 1 on any failure; add `--raw-hex` to list raw colours outside `tokens.css`). Text needs 4.5:1; UI parts need 3:1.

| Pair group | Lowest ratio | Required |
|---|---|---|
| Text (strong, body, muted) on canvas and the 3 surfaces | 4.98 (muted on surface-3) | 4.5 |
| Links on surfaces and brand tint | 5.69 | 4.5 |
| Brand ink on brand tint | 6.68 | 4.5 |
| Text on buttons, all 12 variants and states | 5.03 (white on primary) | 4.5 |
| Signed money on surface-1, canvas, surface-2 | 5.76 | 4.5 |
| Pill text on pill fill, 10 statuses | 5.51 | 4.5 |
| Pill text directly on white, 6 statuses | 5.93 | 4.5 |
| Dev chrome text | 7.80 | 4.5 |
| Marketing washes (heading, body, muted on hero, band, media) | 5.41 | 4.5 |
| Navy site footer (text, muted, link hover on inverse bg and surface; focus ring on inverse bg) | 8.43 | 4.5 (focus 3.0) |
| Stepper tick on filled step | 5.03 | 4.5 |
| Disputed branch label on white | 6.47 | 4.5 |
| Focus ring on surface-1, canvas, surface-2 | 4.48 | 3.0 |
| Form control border on surface-1 and canvas | 3.20 | 3.0 |
| Stepper upcoming ring, done and Released fills on white | 3.39 | 3.0 |

Selected rows (full 88-row table: run the script):

| Foreground | Background | Ratio |
|---|---|---|
| `--color-text-strong` | `--color-surface-1` | 15.01 |
| `--color-text` | `--color-surface-1` | 9.02 |
| `--color-text-muted` | `--color-surface-1` | 6.08 |
| `--color-text-muted` | `--color-surface-3` | 4.98 |
| `--color-link` | `--color-surface-1` | 6.39 |
| `--color-action-fg` | `--color-action-primary` | 5.03 |
| `--color-action-fg` | `--color-action-settle` | 5.34 |
| `--color-action-fg` | `--color-action-danger` | 6.47 |
| `--color-money-in` | `--color-surface-1` | 6.61 |
| `--color-money-out` | `--color-surface-1` | 6.47 |
| `--status-pending-funding-fg` | `--status-pending-funding-bg` | 5.51 |
| `--color-dev-fg` | `--color-dev-bg` | 7.80 |
| `--color-focus` | `--color-surface-2` | 4.48 |
| `--color-border-control` | `--color-canvas` | 3.20 |

Hairline borders (1.21:1 and 1.43:1) are decorative and exempt. Where a boundary carries meaning (inputs, stepper rings) the 3:1 token is used instead.

Values tuned during the gate: `--ink-500` (muted text) and `--ink-400` (control border) were darkened once after the first run failed two pairs (muted on surface-3 at 4.39, control border on canvas at 2.96).

## Downstream migration list (Stage 3 and 4, done)

All raw colour literals outside `tokens.css` are gone (`check_contrast.py --raw-hex` lists none).

| File | What changed |
|---|---|
| `fragments/header.jspf` | `class="dark"` removed. The favicon keeps two literal colours inside a data URI, as a favicon cannot read CSS variables; they are not flagged by the scanner and are commented |
| `static/js/tailwind-fallback.js` | The vendored hex palette was replaced by a small first-party shim. The reset it used to provide now lives in `tokens.css`, so the page looks the same online and offline |
| `health-ui.jsp` | Rewritten on tokens |

Component CSS reviewed: `.input` fills with surface-1, the nav uses `--shadow-card`, `.btn--primary` exists, `.segmented`, `.toast` and `.dialog` use the floating and overlay shadows.
