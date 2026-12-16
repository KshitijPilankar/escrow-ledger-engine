/*
 * DevRoleSwitcher behaviour. Loaded ONLY in the dev profile (footer.jspf), so a production page
 * never carries this script or the bar markup. One click signs in as a seeded role: no logout step.
 *
 * Every tab shares one session cookie, so a sign-in here would leave other open tabs holding a dead
 * CSRF token. After a switch this tab publishes the new user (BroadcastChannel, with a storage
 * fallback, see EscrowUi.publishSession) and every other tab shows the SessionChangedBar.
 */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const bar = document.getElementById('dev-bar');
    if (!bar) return;

    // On signed-out pages the bar is sticky at the top and the status bars sit under it.
    // Docked in the sidebar it takes no page offset.
    if (bar.dataset.placement !== 'sidebar') {
        const syncOffset = () => document.documentElement.style.setProperty('--dev-bar-height', `${bar.offsetHeight}px`);
        syncOffset();
        if (typeof ResizeObserver === 'function') new ResizeObserver(syncOffset).observe(bar);
    }

    function routeAfterSwitch(role) {
        const path = window.location.pathname.slice(api.contextPath.length);
        // The server sends an arbitrator away from the inspector; do it without a flash of a redirect.
        if (role === 'ARBITRATOR' && path === '/inspector') {
            window.location.href = `${api.contextPath}/dashboard`;
            return;
        }
        window.location.reload();
    }

    bar.addEventListener('click', event => {
        const choice = event.target.closest('[data-dev-role]');
        if (!choice || choice.disabled) return;
        if (api.userId && choice.getAttribute('aria-pressed') === 'true') return;

        ui.withBusy(choice, async () => {
            try {
                const user = await api.request('/api/auth/login', {
                    method: 'POST',
                    idempotent: false,
                    body: { email: choice.dataset.email, password: choice.dataset.pass }
                });
                // The login rotated the session: take the new token before anything else is sent.
                api.setCsrfToken(user.csrfToken);
                ui.publishSession({ userId: user.id, name: user.fullName, role: user.role });
                routeAfterSwitch(user.role);
            } catch (err) {
                api.toast(err.message || 'Could not switch role. Try again.', 'error');
            }
        });
    });
});
