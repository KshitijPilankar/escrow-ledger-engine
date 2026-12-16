/*
 * Landing page (v2.1): the interactive escrow example in the hero, the optional video switch, and the
 * once-per-section scroll reveal. Static example data only: nothing here calls the API.
 *
 * Motion budget (docs/screens/landing.md): the hero reveal on load is the one signature moment. Inside the
 * card, figures and words change at once; only the coin on the money track moves (a transform). Sections
 * below the hero fade in once with at most a 16 px rise. Reduced motion drops every movement.
 */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const AMOUNT = '₹45,000.00';
    const NONE = '₹0.00';

    // Figures and the spoken summary per step. The visible sentences live in landing.jsp (one per step).
    const STEPS = {
        lock: { holder: 'escrow', escrow: AMOUNT, wallet: NONE, said: `Lock: ${AMOUNT} moved from the payment gateway into escrow.` },
        deliver: { holder: 'escrow', escrow: AMOUNT, wallet: NONE, said: `Deliver: no money moves. ${AMOUNT} stays in escrow during the review.` },
        release: { holder: 'wallet', escrow: NONE, wallet: AMOUNT, said: `Release: ${AMOUNT} moved from escrow to Priya’s wallet.` }
    };
    const ORDER = ['lock', 'deliver', 'release'];
    const CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" '
        + 'stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';

    function setText(node, text) {
        if (node && node.textContent !== text) node.textContent = text;
    }

    /* ---- EscrowDemo ---- */

    const demo = document.querySelector('[data-escrow-demo]');
    if (demo) {
        const buttons = Array.from(demo.querySelectorAll('[data-demo-step]'));
        const track = demo.querySelector('.money-track');

        const show = key => {
            const step = STEPS[key];
            const at = ORDER.indexOf(key);
            demo.dataset.step = key;
            buttons.forEach((button, index) => {
                const state = index < at ? 'done' : (index === at ? (key === 'release' ? 'final' : 'current') : 'todo');
                button.dataset.state = state;
                button.setAttribute('aria-pressed', String(index === at));
                const node = button.querySelector('.demo-step__node');
                const glyph = state === 'done' || state === 'final' ? CHECK : String(index + 1);
                if (node.innerHTML !== glyph) node.innerHTML = glyph;
            });
            track.dataset.holder = step.holder;
            setText(demo.querySelector('[data-demo-escrow]'), step.escrow);
            setText(demo.querySelector('[data-demo-wallet]'), step.wallet);
            demo.querySelectorAll('.demo-swap__state').forEach(state => {
                state.toggleAttribute('data-on', state.dataset.variant === key);
            });
            setText(demo.querySelector('[data-demo-live]'), step.said);
        };

        demo.addEventListener('click', event => {
            const button = event.target.closest('[data-demo-step]');
            if (button && demo.dataset.step !== button.dataset.demoStep) show(button.dataset.demoStep);
        });
        // Arrow keys move between the three steps, like any segmented control.
        demo.addEventListener('keydown', event => {
            const button = event.target.closest('[data-demo-step]');
            if (!button || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
            const next = buttons[(buttons.indexOf(button) + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
            next.focus();
            show(next.dataset.demoStep);
            event.preventDefault();
        });
    }

    /* ---- HeroStage: example or video (only when a video is set) ---- */

    const stage = document.querySelector('[data-hero-stage]');
    if (stage && stage.dataset.videoSrc) {
        stage.addEventListener('click', event => {
            const choice = event.target.closest('[data-stage-view]');
            if (!choice) return;
            const view = choice.dataset.stageView;
            stage.querySelectorAll('[data-stage-view]').forEach(b => b.setAttribute('aria-pressed', String(b === choice)));
            stage.querySelectorAll('[data-stage-panel]').forEach(panel => { panel.hidden = panel.dataset.stagePanel !== view; });
            if (view !== 'video') stage.querySelectorAll('video').forEach(v => v.pause());
        });
    }

    /* ---- Scroll reveal: once per section, below the hero only ---- */

    if (typeof IntersectionObserver !== 'function') return;
    const sections = Array.from(document.querySelectorAll('.landing .section-block, .site-footer'));
    const viewport = window.innerHeight || document.documentElement.clientHeight;
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.dataset.reveal = 'shown';
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    sections.forEach(section => {
        // Anything already on screen (a short page, a deep link) is never hidden.
        if (section.getBoundingClientRect().top < viewport * 0.9) return;
        section.dataset.reveal = 'pending';
        observer.observe(section);
    });
});
