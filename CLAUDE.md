## Motion & Micro-Interaction System

Applies to every component in `frontend/`. Shared primitives live in `frontend/src/components/motion/`; use them before writing new motion. New code imports from `motion/react`.

- Entrances use `ease-out`, 150–250ms. Exits are about 20% shorter. Everyday UI never exceeds 300ms.
- Popovers and dropdowns start from `scale(0.95)` (never `0`), with `transform-origin` anchored to their trigger.
- List rows stagger by `30ms`; secondary details trail by about `50ms`.
- Buttons press with `active:scale-[0.97]` over `150ms`. No spring bounce or overshoot on everyday modals or settings.
- High-frequency actions (keyboard navigation, `Cmd/Ctrl+K`, sidebar clicks) stay near-instant.
- Animate only `transform`, `opacity` and `clip-path`. Always respect `useReducedMotion` / `prefers-reduced-motion`.
- Small controls and sliders have a `44x44px` minimum hit area, without changing their visual size.
- Every `₹` column is `text-right tabular-nums`. Keep `:focus-visible` outlines.
- No `✨` icons, no fake pulsing green dots, no arrows on secondary buttons.
- Every empty state has an icon, one line of explanation and a primary action (`components/empty-state.tsx`).

Deliberate exceptions, not precedents:

- `ReceiptPrinter` prints over ~850ms: a one-off moment after money moves.
- `HoldToConfirmButton` fills over 1.2s: the duration is the safeguard.
- `SuccessCheckmark` draws over ~700ms.
- `CopyButton` crossfades with a small `blur` on its 16px icon.
- `LiquidTabs` uses a spring pill (`stiffness: 420, damping: 34`).
