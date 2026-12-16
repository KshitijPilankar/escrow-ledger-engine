/*
 * Shell UI primitives: dialogs, drawer, busy buttons, empty states, skeletons, Stepper, NextCue,
 * ContractProgress, StatTile, HealthBanner, HealthStrip, FilterChips, Switch, Disclosure, PasswordField,
 * MediaFrame, SessionChangedBar, OfflineBar, and the AppShell (sidebar drawer + wallet badge).
 * Loaded after api.js. User data only ever goes in through textContent or escapeHtml.
 * No business logic and no data fetching lives in a primitive (presets call the API on confirm only).
 * One exception: on an app page whose script does not feed the sidebar wallet badge (main has no
 * data-wallet-feed), the shell reads /api/wallet once so the badge never sits on a skeleton.
 */
(function () {
    'use strict';

    const api = window.EscrowApi;
    let openDialog = null;
    let idCounter = 0;
    let lockedReason = '';

    const esc = api.escapeHtml;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function nextId() {
        idCounter += 1;
        return `ui-${idCounter}`;
    }

    function button(label, className) {
        const node = el('button', className, label);
        node.type = 'button';
        return node;
    }

    function fromHtml(html) {
        const template = document.createElement('template');
        template.innerHTML = html.trim();
        return template.content.firstElementChild;
    }

    /* ================================================================ Stepper */

    const STEP_NAMES = ['Pending', 'Funded', 'Submitted', 'Released'];

    /**
     * Maps a milestone status onto the four steps, including the three statuses that leave the main path.
     * Returns [{ name, state, glyph, note }] where state is one of
     * done | current | todo | dim | final | dispute | refund | cancel.
     */
    function stepperModel(status, ctx) {
        const delivered = Boolean(ctx && ctx.hasDeliverable);
        const names = STEP_NAMES.slice();
        const model = names.map(name => ({ name, state: 'todo' }));
        const set = (index, state, name, note) => {
            model[index].state = state;
            if (name) model[index].name = name;
            if (note) model[index].note = note;
        };
        switch (status) {
            case 'PENDING_FUNDING':
                set(0, 'current');
                break;
            case 'FUNDED':
                set(0, 'done');
                set(1, 'current');
                break;
            case 'SUBMITTED':
                set(0, 'done');
                set(1, 'done');
                set(2, 'current');
                break;
            case 'RELEASED':
                set(0, 'done');
                set(1, 'done');
                set(2, 'done');
                set(3, 'final');
                break;
            case 'DISPUTED':
                set(0, 'done');
                set(1, 'done');
                if (delivered) {
                    set(2, 'done');
                    set(3, 'dispute', 'Paused: dispute open', 'dispute open, nothing moves until it is decided');
                } else {
                    set(2, 'dispute', 'Paused: dispute open', 'dispute open, nothing moves until it is decided');
                }
                break;
            case 'REFUNDED':
                set(0, 'done');
                set(1, 'done');
                set(2, delivered ? 'done' : 'dim');
                set(3, 'refund', 'Refunded', 'refunded to the client');
                break;
            case 'CANCELLED':
                set(0, 'done');
                set(1, 'cancel', 'Cancelled', 'cancelled before any money was locked');
                set(2, 'dim');
                set(3, 'dim');
                break;
            default:
                break;
        }
        return model;
    }

    const STEP_SR = {
        done: 'completed',
        current: 'current step',
        todo: 'not reached yet',
        dim: 'not reached',
        final: 'completed, money released'
    };

    function stepGlyph(step, index) {
        switch (step.state) {
            case 'done':
            case 'final':
                return api.icon('check');
            case 'dispute':
                return api.icon('pause');
            case 'refund':
                return api.icon('back');
            case 'cancel':
                return api.icon('x');
            default:
                return String(index + 1);
        }
    }

    /**
     * Four steps: Pending, Funded, Submitted, Released, plus Disputed, Refunded and Cancelled end-caps.
     * ctx: { hasDeliverable, pendingLabel, captions: { 0..3: text }, chips: [{ text, tone }] }
     * Returns an HTML string. Every step carries a number or icon plus a word, never colour alone.
     */
    function stepperHtml(status, ctx) {
        const options = ctx || {};
        const model = stepperModel(status, options);
        const items = model.map((step, index) => {
            const current = step.state === 'current';
            const label = current && options.pendingLabel ? options.pendingLabel : step.name;
            const caption = options.captions && options.captions[index];
            const spoken = step.note || STEP_SR[step.state] || '';
            const busy = current && options.pendingLabel ? ' aria-busy="true"' : '';
            return `<li class="stepper__step" data-state="${step.state}"${current ? ' aria-current="step"' : ''}${busy}>`
                + `<span class="stepper__node" aria-hidden="true">${stepGlyph(step, index)}</span>`
                + '<span class="stepper__text">'
                + `<span class="stepper__label"><span class="stepper__name">${esc(label)}</span><span class="sr-only"> (${esc(spoken)})</span></span>`
                + (caption ? `<span class="stepper__caption">${esc(caption)}</span>` : '')
                + '</span></li>';
        }).join('');
        const chips = (options.chips || []).filter(Boolean).map(chip =>
            `<li class="tag${chip.tone ? ` tag--${chip.tone}` : ''}">${esc(chip.text)}</li>`).join('');
        return `<div class="stepper-block" data-status="${esc(status)}">`
            + `<ol class="stepper" aria-label="Milestone progress">${items}</ol>`
            + (chips ? `<ul class="stepper-chips">${chips}</ul>` : '')
            + '</div>';
    }

    function stepper(status, ctx) {
        return fromHtml(stepperHtml(status, ctx));
    }

    /** Relabels the current step while a money action is in flight ("Locking…"); null restores it. */
    function stepperPending(root, label) {
        if (!root) return;
        const current = root.querySelector('.stepper__step[aria-current="step"]');
        if (!current) return;
        const name = current.querySelector('.stepper__name');
        if (!name) return;
        if (label) {
            if (!current.dataset.restoreName) current.dataset.restoreName = name.textContent;
            name.textContent = label;
            current.setAttribute('aria-busy', 'true');
        } else if (current.dataset.restoreName) {
            name.textContent = current.dataset.restoreName;
            delete current.dataset.restoreName;
            current.removeAttribute('aria-busy');
        }
    }

    /* ================================================== NextCue, ContractProgress */

    function nextCueHtml(text) {
        return '<p class="next-cue"><span class="next-cue__label">What happens next?</span> '
            + `<span class="next-cue__text">${esc(text)}</span></p>`;
    }

    function nextCue(text) {
        return fromHtml(nextCueHtml(text));
    }

    /**
     * progress: { released, total, releasedPaise, totalPaise }
     * "1 of 3 released, ₹45,000.00 of ₹1,35,000.00"
     */
    function contractProgressHtml(progress) {
        const total = Math.max(Number(progress.total) || 0, 0);
        const released = Math.min(Math.max(Number(progress.released) || 0, 0), total);
        const text = total === 0
            ? 'No milestones yet'
            : `${released} of ${total} released, ${api.formatInr(progress.releasedPaise)} of ${api.formatInr(progress.totalPaise)}`;
        return '<div class="contract-progress">'
            + `<p class="contract-progress__text tabular">${esc(text)}</p>`
            + `<progress class="contract-progress__bar" max="${total || 1}" value="${released}" aria-label="Milestones released">${esc(text)}</progress>`
            + '</div>';
    }

    /* ======================================== StatTile, HealthBanner, chips, switch */

    /** tile: { figure, label, verdict?, state?: 'ok' | 'bad' | 'idle' } */
    function statTileHtml(tile) {
        return `<div class="stat-tile" data-state="${esc(tile.state || 'idle')}">`
            + '<div class="stat-tile__body">'
            + `<p class="stat-tile__label">${esc(tile.label)}</p>`
            + (tile.verdict ? `<p class="stat-tile__verdict">${esc(tile.verdict)}</p>` : '')
            + '</div>'
            + `<p class="stat-tile__figure tabular">${esc(tile.figure)}</p>`
            + '</div>';
    }

    const HEALTH_COPY = {
        unknown: { icon: 'clock', text: 'Checking the books…' },
        ok: { icon: 'check', text: 'Books balance: every transaction adds up to zero and every account matches its entries.' }
    };

    function healthText(health) {
        if (!health) return HEALTH_COPY.unknown.text;
        if (health.healthy) return HEALTH_COPY.ok.text;
        const parts = [];
        const unbalanced = Number(health.unbalancedTransactions) || 0;
        const drift = Number(health.mismatchedAccounts) || 0;
        if (unbalanced) parts.push(`${unbalanced} ${unbalanced === 1 ? 'transaction does not' : 'transactions do not'} add up to zero`);
        if (drift) parts.push(`${drift} ${drift === 1 ? 'account disagrees' : 'accounts disagree'} with ${drift === 1 ? 'its' : 'their'} entries`);
        return `Needs attention: ${parts.join(' and ')}.`;
    }

    /**
     * Banner that updates in place (polled). health: { healthy, unbalancedTransactions, mismatchedAccounts } | null
     * Returns { node, update(health) }. Text is only rewritten when it changes.
     */
    function healthBanner(health) {
        const node = el('div', 'health-banner');
        const iconBox = el('span', 'health-banner__icon');
        iconBox.setAttribute('aria-hidden', 'true');
        const text = el('p', 'health-banner__text');
        node.append(iconBox, text);
        const update = next => {
            const state = !next ? 'unknown' : (next.healthy ? 'ok' : 'bad');
            if (node.dataset.state !== state) {
                node.dataset.state = state;
                node.setAttribute('role', state === 'bad' ? 'alert' : 'status');
                iconBox.innerHTML = api.icon(state === 'ok' ? 'check' : (state === 'bad' ? 'alert' : 'clock'));
            }
            const message = healthText(next);
            if (text.textContent !== message) text.textContent = message;
        };
        update(health);
        return { node, update };
    }

    /**
     * HealthStrip (v2.1, admin inspector): verdict | unbalanced transactions | balance drift | Refresh.
     * health: { healthy, unbalancedTransactions, mismatchedAccounts }, null while checking, false if it failed.
     * options: { onRefresh }.
     * Returns { node, update(health), refreshButton }. Updates in place; text only changes when it differs.
     */
    function healthStrip(health, options) {
        const opts = options || {};
        const node = el('div', 'health-strip');
        node.setAttribute('aria-label', 'Ledger health');
        node.setAttribute('role', 'group');

        const verdict = el('div', 'health-strip__item health-strip__verdict');
        const verdictIcon = el('span');
        verdictIcon.setAttribute('aria-hidden', 'true');
        const verdictText = el('span');
        verdict.append(verdictIcon, verdictText);

        const metric = label => {
            const item = el('div', 'health-strip__item');
            const figure = el('span', 'health-strip__figure', '—');
            item.append(el('span', 'health-strip__label', label), figure);
            return { item, figure };
        };
        const unbalanced = metric('Unbalanced transactions');
        const drift = metric('Balance drift');

        const action = el('div', 'health-strip__item health-strip__action');
        const refresh = button('', 'btn btn--quiet');
        refresh.innerHTML = `${api.icon('refresh')}<span>Refresh</span>`;
        if (opts.onRefresh) refresh.addEventListener('click', () => withBusy(refresh, opts.onRefresh));
        action.appendChild(refresh);
        node.append(verdict, unbalanced.item, drift.item, action);

        // The verdict is the only live part: announced once when it changes, never on every poll.
        const live = el('span', 'sr-only');
        live.setAttribute('role', 'status');
        node.appendChild(live);

        const setFigure = (target, value) => {
            const text = value === null ? '—' : String(value);
            if (target.textContent !== text) target.textContent = text;
            target.dataset.nonzero = String(Boolean(value));
        };
        const update = next => {
            const state = next === false ? 'error' : (!next ? 'unknown' : (next.healthy ? 'ok' : 'bad'));
            const LABEL = { ok: 'Books balanced', bad: 'Needs attention', unknown: 'Checking…', error: 'Could not check' };
            const ICON = { ok: 'check', bad: 'alert', unknown: 'clock', error: 'wifi' };
            if (node.dataset.state !== state) {
                node.dataset.state = state;
                verdictIcon.innerHTML = api.icon(ICON[state]);
                verdictText.textContent = LABEL[state];
                live.textContent = state === 'ok' || state === 'bad' ? healthText(next) : '';
            }
            setFigure(unbalanced.figure, next ? Number(next.unbalancedTransactions) || 0 : null);
            setFigure(drift.figure, next ? Number(next.mismatchedAccounts) || 0 : null);
            drift.item.title = 'Accounts whose stored balance disagrees with the sum of their entries';
        };
        update(health);
        return { node, update, refreshButton: refresh };
    }

    /**
     * Single-choice filter chips. options: { label, items: [{ value, label, count? }], value, onChange(value) }
     * Returns { node, setValue(value), setCounts({ value: count }) }. Pressing a chip applies at once.
     */
    function filterChips(options) {
        const node = el('div', 'filter-chips');
        node.setAttribute('role', 'group');
        node.setAttribute('aria-label', options.label);
        let current = options.value !== undefined ? options.value : options.items[0].value;
        const buttons = new Map();

        const paint = () => buttons.forEach((b, value) => b.setAttribute('aria-pressed', String(value === current)));
        options.items.forEach(item => {
            const chip = button('', 'chip');
            chip.append(el('span', 'chip__label', item.label));
            const count = el('span', 'chip__count tabular', item.count === undefined ? '' : item.count);
            if (item.count === undefined) count.hidden = true;
            chip.append(count);
            chip.addEventListener('click', () => {
                if (current === item.value) return;
                current = item.value;
                paint();
                if (options.onChange) options.onChange(current);
            });
            buttons.set(item.value, chip);
            node.appendChild(chip);
        });
        paint();

        return {
            node,
            setValue(value) {
                current = value;
                paint();
            },
            setCounts(counts) {
                buttons.forEach((chip, value) => {
                    const count = chip.querySelector('.chip__count');
                    if (counts[value] === undefined) return;
                    const text = String(counts[value]);
                    if (count.textContent !== text) count.textContent = text;
                    count.hidden = false;
                });
            }
        };
    }

    /** options: { label, checked, hint?, onChange(checked) }. A real checkbox with role="switch". */
    function switchControl(options) {
        const id = nextId();
        const wrap = el('label', 'switch');
        wrap.htmlFor = id;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.className = 'switch__input';
        input.setAttribute('role', 'switch');
        input.checked = Boolean(options.checked);
        const track = el('span', 'switch__track');
        track.setAttribute('aria-hidden', 'true');
        track.appendChild(el('span', 'switch__thumb'));
        wrap.append(input, track, el('span', 'switch__label', options.label));
        input.addEventListener('change', () => {
            if (options.onChange) options.onChange(input.checked);
        });
        return { node: wrap, input };
    }

    /** options: { id?, summary, body (HTML string, already escaped), open? } */
    function disclosureHtml(options) {
        return `<details class="disclosure"${options.id ? ` id="${esc(options.id)}"` : ''}${options.open ? ' open' : ''}>`
            + `<summary>${esc(options.summary)}</summary>`
            + `<div class="disclosure__body">${options.body}</div></details>`;
    }

    /* ================================================= PasswordField, RadioCard */

    /** Delegated: one listener serves every [data-password-toggle] button on the page. */
    function initPasswordFields() {
        document.addEventListener('click', event => {
            const toggle = event.target.closest('[data-password-toggle]');
            if (!toggle) return;
            const input = document.getElementById(toggle.getAttribute('aria-controls'));
            if (!input) return;
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            toggle.textContent = show ? 'Hide' : 'Show';
            toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        });
    }

    /** options: { name, value, title, detail, checked? } -> label node (radio hidden, card is the target). */
    function radioCard(options) {
        const label = el('label', 'radio-card');
        const input = document.createElement('input');
        input.type = 'radio';
        input.className = 'radio-card__input';
        input.name = options.name;
        input.value = options.value;
        if (options.checked) input.checked = true;
        const body = el('span', 'radio-card__body');
        body.append(el('span', 'radio-card__title', options.title), el('span', 'radio-card__detail', options.detail));
        label.append(input, body, el('span', 'radio-card__mark'));
        label.lastChild.setAttribute('aria-hidden', 'true');
        return { node: label, input };
    }

    /* ======================================================== MediaFrame */

    /** A figure[data-video-src] becomes a real <video controls>; same box, same 16:9 ratio, never autoplay. */
    function initMediaFrames() {
        document.querySelectorAll('figure[data-video-src]').forEach(figure => {
            const src = figure.getAttribute('data-video-src');
            if (!src || figure.querySelector('video')) return;
            const video = document.createElement('video');
            video.controls = true;
            video.preload = 'metadata';
            video.src = src;
            const poster = figure.getAttribute('data-poster');
            if (poster) video.poster = poster;
            video.setAttribute('aria-label', 'Milestone Escrow launch video');
            figure.replaceChildren(video);
            figure.removeAttribute('role');
            figure.removeAttribute('aria-label');
            figure.dataset.ready = 'true';
        });
    }

    /* ============================ Write lock, SessionChangedBar, OfflineBar */

    function statusRegion() {
        let region = document.getElementById('status-region');
        if (!region) {
            region = el('div', 'status-region');
            region.id = 'status-region';
            const shell = document.querySelector('.app-shell__main');
            if (shell) shell.prepend(region);
            else document.body.prepend(region);
        }
        return region;
    }

    function applyLock(root) {
        if (!lockedReason) return;
        root.querySelectorAll('[data-write]').forEach(node => {
            const targets = node.tagName === 'FORM' ? node.querySelectorAll('[type="submit"]') : [node];
            targets.forEach(target => {
                if (target.disabled) return;
                target.disabled = true;
                target.dataset.lockDisabled = 'true';
                target.title = lockedReason;
            });
        });
    }

    /** Disables every [data-write] control, with the reason as its tooltip, until lockWrites('') is called. */
    function lockWrites(reason) {
        lockedReason = reason || '';
        api.lockWrites(lockedReason);
        if (lockedReason) {
            applyLock(document);
            return;
        }
        document.querySelectorAll('[data-lock-disabled]').forEach(node => {
            node.disabled = false;
            node.removeAttribute('title');
            delete node.dataset.lockDisabled;
        });
    }

    const lockObserver = new MutationObserver(mutations => {
        if (!lockedReason) return;
        mutations.forEach(mutation => mutation.addedNodes.forEach(node => {
            if (node.nodeType === 1) applyLock(node);
        }));
    });
    document.addEventListener('DOMContentLoaded', () => lockObserver.observe(document.body, { childList: true, subtree: true }));

    function bar(kind, role, iconName, message, actionLabel, onAction) {
        const node = el('div', `status-bar status-bar--${kind}`);
        node.setAttribute('role', role);
        node.innerHTML = `<span class="status-bar__icon">${api.icon(iconName)}</span>`;
        node.appendChild(el('p', 'status-bar__text', message));
        if (actionLabel) {
            const action = button(actionLabel, 'btn btn--neutral');
            action.addEventListener('click', () => onAction(action));
            node.appendChild(action);
        }
        return node;
    }

    let sessionBar = null;

    /** "Your session changed to Priya Nair (Freelancer) in another tab. Reload to continue." */
    function showSessionChanged(change) {
        if (sessionBar) return;
        const who = change && change.name
            ? `Your session changed to ${change.name} (${api.roleLabel(change.role)}) in another tab.`
            : (change && change.signedOut
                ? 'You were signed out in another tab.'
                : 'Your session changed in another tab.');
        sessionBar = bar('session', 'alert', 'alert', `${who} Reload to continue.`, 'Reload', () => window.location.reload());
        statusRegion().appendChild(sessionBar);
        lockWrites('Your session changed in another tab. Reload to continue.');
    }

    const tabId = api.uuid();
    const CHANNEL = 'escrow-session';
    let channel = null;
    try {
        channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
    } catch (_) {
        channel = null;
    }

    function handleSessionMessage(payload) {
        if (!payload || payload.from === tabId || !api.userId) return;
        if (payload.userId === null || payload.userId === undefined) {
            showSessionChanged({ signedOut: true });
        } else if (Number(payload.userId) !== api.userId) {
            showSessionChanged({ name: payload.name, role: payload.role });
        }
    }

    /** Call after a sign-in or sign-out in this tab. user: { userId, name, role } | null */
    function publishSession(user) {
        const payload = {
            from: tabId,
            userId: user ? user.userId : null,
            name: user ? user.name : '',
            role: user ? user.role : '',
            at: Date.now()
        };
        try {
            if (channel) channel.postMessage(payload);
        } catch (_) { /* a closed channel is not an error for the user */ }
        try {
            // Fallback for browsers without BroadcastChannel; the timestamp makes every write a change.
            window.localStorage.setItem(CHANNEL, JSON.stringify(payload));
        } catch (_) { /* storage can be blocked */ }
    }

    function initSessionGuard() {
        if (channel) channel.addEventListener('message', event => handleSessionMessage(event.data));
        window.addEventListener('storage', event => {
            if (event.key !== CHANNEL || !event.newValue) return;
            try {
                handleSessionMessage(JSON.parse(event.newValue));
            } catch (_) { /* ignore a malformed value */ }
        });
        window.addEventListener('escrow:session-changed', () => showSessionChanged(null));
        window.addEventListener('escrow:signed-out', () => publishSession(null));

        // A tab that was hidden may have missed the message.
        let lastCheck = 0;
        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState !== 'visible' || !api.userId || sessionBar) return;
            if (Date.now() - lastCheck < 2000) return;
            lastCheck = Date.now();
            try {
                const me = await api.request('/api/auth/me');
                if (me && Number(me.id) !== api.userId) showSessionChanged({ name: me.fullName, role: me.role });
            } catch (err) {
                if (err && err.status === 401) showSessionChanged({ signedOut: true });
            }
        });
    }

    let offlineBar = null;
    let lastOk = new Date();

    function hideOffline() {
        if (!offlineBar) return;
        offlineBar.remove();
        offlineBar = null;
        if (!sessionBar) lockWrites('');
    }

    function showOffline() {
        if (offlineBar || document.body.dataset.staleStrip === 'true') return;
        const message = `You are offline. Showing what we last loaded at ${api.formatClock(lastOk)}. Changes are off until you reconnect.`;
        offlineBar = bar('offline', 'status', 'wifi', message, 'Try again', async action => {
            action.disabled = true;
            window.dispatchEvent(new CustomEvent('escrow:retry'));
            try {
                await api.request('/api/auth/me');
            } catch (_) { /* still offline: the bar stays */ }
            action.disabled = false;
        });
        statusRegion().appendChild(offlineBar);
        if (!sessionBar) lockWrites('You are offline. Changes are off until you reconnect.');
    }

    function initOfflineBar() {
        window.addEventListener('escrow:network', event => {
            if (event.detail && event.detail.ok) {
                lastOk = new Date();
                hideOffline();
            } else {
                showOffline();
            }
        });
        window.addEventListener('offline', showOffline);
    }

    /* ============================================================== forms */

    /** rows: [{ label, value, money?: boolean, mono?: boolean, block?: boolean }] */
    function summaryList(rows) {
        const list = el('dl', 'summary');
        rows.filter(r => r && r.value !== undefined && r.value !== null && r.value !== '').forEach(r => {
            const row = el('div', r.block ? 'summary__row summary__row--block' : 'summary__row');
            const dd = el('dd', r.money ? 'money' : (r.mono ? 'mono' : ''), r.value);
            row.append(el('dt', '', r.label), dd);
            list.appendChild(row);
        });
        return list;
    }

    /**
     * field: { name, type: 'text' | 'textarea' | 'choice', label, required, maxLength,
     *          placeholder, hint, options: [{ value, title, detail }] }
     */
    function buildField(field) {
        const isChoice = field.type === 'choice';
        const wrap = el(isChoice ? 'fieldset' : 'div', 'field');
        const id = nextId();
        const error = el('p', 'field__error');
        error.id = `${id}-error`;
        error.hidden = true;
        let controls;

        if (isChoice) {
            wrap.appendChild(el('legend', 'field__label', field.label));
            const group = el('div', 'radio-cards');
            controls = field.options.map(option => {
                const card = radioCard({ name: `${id}-${field.name}`, value: option.value, title: option.title, detail: option.detail });
                group.appendChild(card.node);
                return card.input;
            });
            wrap.appendChild(group);
        } else {
            const label = el('label', 'field__label', field.label);
            label.htmlFor = id;
            const input = document.createElement(field.type === 'textarea' ? 'textarea' : 'input');
            input.id = id;
            input.name = field.name;
            input.className = 'input';
            if (field.maxLength) input.maxLength = field.maxLength;
            if (field.placeholder) input.placeholder = field.placeholder;
            wrap.append(label, input);
            controls = [input];
        }

        if (field.hint) {
            const hint = el('span', 'field__hint', field.hint);
            hint.id = `${id}-hint`;
            wrap.appendChild(hint);
        }
        wrap.appendChild(error);

        const describedBy = [field.hint ? `${id}-hint` : '', error.id].filter(Boolean).join(' ');
        controls.forEach(c => c.setAttribute('aria-describedby', describedBy));

        const read = () => {
            if (isChoice) {
                const picked = controls.find(c => c.checked);
                return picked ? picked.value : '';
            }
            return controls[0].value.trim();
        };

        const showError = message => {
            error.textContent = message || '';
            error.hidden = !message;
            controls.forEach(c => c.setAttribute('aria-invalid', message ? 'true' : 'false'));
        };

        controls.forEach(c => c.addEventListener('input', () => showError('')));

        return { field, node: wrap, controls, read, showError };
    }

    function baseDialog(className, title) {
        const dialog = el('dialog', className);
        const form = el('form', 'dialog__form');
        form.noValidate = true;
        const header = el('div', 'dialog__header');
        const heading = el('h2', 'dialog__title', title);
        heading.id = nextId();
        dialog.setAttribute('aria-labelledby', heading.id);
        const close = button('', 'icon-btn');
        close.setAttribute('aria-label', 'Close');
        close.innerHTML = api.icon('x');
        header.append(heading, close);
        const body = el('div', 'dialog__body');
        form.append(header, body);
        dialog.appendChild(form);
        return { dialog, form, body, close };
    }

    /** Animates out, removes the node and gives focus back to whatever opened it. */
    function teardown(dialog, opener) {
        dialog.dataset.leaving = 'true';
        setTimeout(() => {
            if (dialog.open) dialog.close();
            dialog.remove();
            if (openDialog === dialog) openDialog = null;
            if (opener && opener.isConnected) opener.focus();
        }, 150);
    }

    function show(dialog) {
        document.body.appendChild(dialog);
        openDialog = dialog;
        dialog.showModal();
    }

    /**
     * Confirmation or input dialog.
     *
     * options: { title, description, summary, fields, confirmLabel: string | (values) => string,
     *            cancelLabel, tone: 'primary' | 'settle' | 'danger' | 'neutral', focusCancel,
     *            onConfirm(values, { idempotencyKey }) }
     *
     * Resolves { confirmed, values, result }. A failed onConfirm keeps the dialog open with
     * the typed input intact; retrying unchanged values reuses the same Idempotency-Key.
     */
    function dialog(options) {
        if (openDialog) return Promise.resolve({ confirmed: false });

        const opener = document.activeElement;
        const tone = options.tone || 'neutral';
        const ui = baseDialog('dialog', options.title);

        if (options.description) {
            const description = el('p', 'dialog__description', options.description);
            description.id = nextId();
            ui.dialog.setAttribute('aria-describedby', description.id);
            ui.body.appendChild(description);
        }
        if (options.summary) ui.body.appendChild(summaryList(options.summary));

        const fields = (options.fields || []).map(buildField);
        fields.forEach(f => ui.body.appendChild(f.node));

        const alert = el('p', 'alert');
        alert.setAttribute('role', 'alert');
        alert.hidden = true;
        ui.body.appendChild(alert);

        const footer = el('div', 'dialog__footer');
        const cancel = button(options.cancelLabel || 'Go back', 'btn btn--quiet');
        const confirm = el('button', `btn btn--${tone} btn--lg`);
        confirm.type = 'submit';
        footer.append(cancel, confirm);
        ui.form.appendChild(footer);

        const values = () => fields.reduce((acc, f) => {
            acc[f.field.name] = f.read();
            return acc;
        }, {});

        const updateLabel = () => {
            confirm.textContent = typeof options.confirmLabel === 'function'
                ? options.confirmLabel(values())
                : (options.confirmLabel || 'Confirm');
        };
        updateLabel();
        ui.form.addEventListener('change', updateLabel);

        return new Promise(resolve => {
            let busy = false;
            let settled = false;
            let lastSignature = null;
            let idempotencyKey = null;

            const finish = outcome => {
                if (settled) return;
                settled = true;
                teardown(ui.dialog, opener);
                resolve(outcome);
            };
            const dismiss = () => {
                if (!busy) finish({ confirmed: false });
            };

            const setBusy = state => {
                busy = state;
                confirm.setAttribute('aria-busy', String(state));
                [cancel, ui.close, confirm].forEach(b => { b.disabled = state; });
                fields.forEach(f => f.controls.forEach(c => { c.disabled = state; }));
            };

            cancel.addEventListener('click', dismiss);
            ui.close.addEventListener('click', dismiss);

            // Escape is blocked while a request is pending.
            ui.dialog.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    dismiss();
                }
            });
            ui.dialog.addEventListener('cancel', e => {
                e.preventDefault();
                dismiss();
            });

            // A backdrop click closes only if nothing has been entered.
            let pressedBackdrop = false;
            ui.dialog.addEventListener('pointerdown', e => { pressedBackdrop = e.target === ui.dialog; });
            ui.dialog.addEventListener('click', e => {
                const dirty = fields.some(f => f.read() !== '');
                if (e.target === ui.dialog && pressedBackdrop && !dirty) dismiss();
            });

            ui.form.addEventListener('submit', async e => {
                e.preventDefault();
                if (busy) return;

                const current = values();
                let firstInvalid = null;
                fields.forEach(f => {
                    const missing = f.field.required && !current[f.field.name];
                    f.showError(missing ? (f.field.requiredMessage || `${f.field.label} is required.`) : '');
                    if (missing && !firstInvalid) firstInvalid = f;
                });
                if (firstInvalid) {
                    firstInvalid.controls[0].focus();
                    return;
                }

                const signature = JSON.stringify(current);
                if (signature !== lastSignature) {
                    lastSignature = signature;
                    idempotencyKey = api.uuid();
                }

                alert.hidden = true;
                setBusy(true);
                try {
                    const result = options.onConfirm
                        ? await options.onConfirm(current, { idempotencyKey })
                        : undefined;
                    finish({ confirmed: true, values: current, result });
                } catch (err) {
                    setBusy(false);
                    const message = (err && err.message) || 'That did not go through. Refresh the page to check the milestone, then try again.';
                    alert.textContent = message;
                    alert.hidden = false;
                    confirm.focus();
                }
            });

            show(ui.dialog);

            // Inputs first; otherwise the safe choice, never the destructive button.
            if (fields.length) {
                fields[0].controls[0].focus();
            } else {
                (tone === 'danger' || options.focusCancel ? cancel : confirm).focus();
            }
        });
    }

    /** Read-only side panel (bottom sheet on phones). content: a Node, or summary rows. */
    function drawer(options) {
        if (openDialog) return;
        const opener = document.activeElement;
        const ui = baseDialog('dialog dialog--drawer', options.title);
        if (options.content instanceof Node) {
            ui.body.appendChild(options.content);
        } else if (Array.isArray(options.content)) {
            ui.body.appendChild(summaryList(options.content));
        }

        const dismiss = () => teardown(ui.dialog, opener);
        ui.close.addEventListener('click', dismiss);
        ui.dialog.addEventListener('cancel', e => {
            e.preventDefault();
            dismiss();
        });
        ui.dialog.addEventListener('click', e => { if (e.target === ui.dialog) dismiss(); });
        ui.form.addEventListener('submit', e => e.preventDefault());

        show(ui.dialog);
        ui.close.focus();
    }

    /* ---- presets for the settlement actions ---- */

    function post(path, body, idempotencyKey) {
        return api.request(path, { method: 'POST', body, idempotencyKey });
    }

    /** Lets a caller relabel the stepper ("Locking…") while the request is in flight. */
    async function pendingWhile(m, label, task) {
        if (typeof m.onPending === 'function') m.onPending(label);
        try {
            return await task();
        } finally {
            if (typeof m.onPending === 'function') m.onPending(null);
        }
    }

    function milestoneRows(m, extra) {
        return [
            { label: 'Milestone', value: m.title || 'This milestone' },
            { label: 'Amount', value: api.formatInr(m.amountPaise), money: true }
        ].concat(extra || []);
    }

    /*
     * Locking and releasing cannot be undone, so focus starts on "Go back": pressing Enter twice
     * on the opening button must not move money.
     */

    /** m: { id, title, amountPaise, freelancerName, onPending? } */
    async function confirmFund(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Lock funds?',
            description: `You pay ${amount} through the payment gateway (simulated) and it is held in escrow. A locked milestone cannot be cancelled.`,
            summary: milestoneRows(m, [
                { label: 'Held in escrow for', value: m.freelancerName },
                { label: 'What happens next', value: `${api.firstName(m.freelancerName)} sees the money is safe and starts work.`, block: true }
            ]),
            confirmLabel: `Lock ${amount}`,
            tone: 'settle',
            focusCancel: true,
            onConfirm: (_, { idempotencyKey }) =>
                pendingWhile(m, 'Locking…', () => post(`/api/milestones/${m.id}/fund`, {}, idempotencyKey))
        });
        if (outcome.confirmed) api.toast(`${amount} is now locked in escrow.`, 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise, freelancerName, onPending? } */
    async function confirmApprove(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Approve and release?',
            description: `${amount} is paid to ${m.freelancerName}. This cannot be undone.`,
            summary: milestoneRows(m, [
                { label: 'Paid to', value: `${m.freelancerName} (wallet)` },
                { label: 'What happens next', value: 'The milestone is marked Released and both sides get a receipt in the ledger.', block: true }
            ]),
            confirmLabel: `Approve and release ${amount}`,
            tone: 'settle',
            focusCancel: true,
            onConfirm: (_, { idempotencyKey }) =>
                pendingWhile(m, 'Releasing…', () => post(`/api/milestones/${m.id}/approve`, {}, idempotencyKey))
        });
        if (outcome.confirmed) api.toast(`${amount} paid to ${m.freelancerName}.`, 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise } */
    async function disputeReason(m) {
        const outcome = await dialog({
            title: `Raise a dispute on “${m.title}”`,
            description: 'The money stays locked until a neutral arbitrator sends all of it to one side. A dispute cannot be withdrawn.',
            summary: milestoneRows(m),
            fields: [{
                name: 'reason',
                type: 'textarea',
                label: 'What went wrong?',
                required: true,
                requiredMessage: 'Describe what went wrong.',
                maxLength: 1000,
                placeholder: 'For example: two of five screens are missing',
                hint: 'The arbitrator reads this. Up to 1000 characters.'
            }],
            confirmLabel: 'Raise dispute',
            tone: 'danger',
            onConfirm: (v, { idempotencyKey }) =>
                post(`/api/milestones/${m.id}/disputes`, { reason: v.reason }, idempotencyKey)
        });
        if (outcome.confirmed) api.toast('Dispute raised. The money stays locked until an arbitrator decides.', 'success');
        return outcome;
    }

    /** d: a row from GET /api/disputes (optional onPending) */
    async function resolveDispute(d) {
        const amount = api.formatInr(d.amountPaise);
        const outcome = await dialog({
            title: `Decide the dispute on “${d.milestoneTitle}”`,
            description: 'All of the escrowed amount goes to one side. This cannot be undone.',
            summary: [
                { label: 'Milestone', value: d.milestoneTitle },
                { label: 'Amount in escrow', value: amount, money: true },
                { label: 'Opened by', value: d.openedByName },
                { label: 'Reason', value: d.reason, block: true }
            ],
            fields: [
                {
                    name: 'resolution',
                    type: 'choice',
                    label: 'Who receives the money?',
                    required: true,
                    requiredMessage: 'Choose who receives the money.',
                    options: [
                        { value: 'RELEASE', title: 'Pay the freelancer', detail: `${d.freelancerName} receives ${amount}` },
                        { value: 'REFUND', title: 'Return to the client', detail: `${d.clientName} receives ${amount}` }
                    ]
                },
                {
                    name: 'notes',
                    type: 'textarea',
                    label: 'Decision notes',
                    required: true,
                    requiredMessage: 'Record why you decided this.',
                    maxLength: 1000,
                    hint: 'Stored with the dispute record.'
                }
            ],
            confirmLabel: v => {
                if (v.resolution === 'RELEASE') return `Pay ${amount} to the freelancer`;
                if (v.resolution === 'REFUND') return `Return ${amount} to the client`;
                return 'Record decision';
            },
            // No outcome is preselected; the label states the chosen one.
            tone: 'settle',
            onConfirm: (v, { idempotencyKey }) =>
                pendingWhile(d, 'Deciding…', () =>
                    post(`/api/disputes/${d.id}/resolve`, { resolution: v.resolution, notes: v.notes }, idempotencyKey))
        });
        if (outcome.confirmed) {
            const verb = outcome.values.resolution === 'RELEASE'
                ? `paid to ${d.freelancerName}`
                : `returned to ${d.clientName}`;
            api.toast(`Dispute decided: ${amount} ${verb}.`, 'success');
        }
        return outcome;
    }

    /** m: { id, title, amountPaise } */
    async function confirmCancel(m) {
        const outcome = await dialog({
            title: 'Cancel this milestone?',
            description: 'Nothing is locked yet, so no money moves. A cancelled milestone cannot be reopened.',
            summary: milestoneRows(m),
            cancelLabel: 'Keep milestone',
            confirmLabel: 'Cancel milestone',
            tone: 'danger',
            onConfirm: (_, { idempotencyKey }) => post(`/api/milestones/${m.id}/cancel`, {}, idempotencyKey)
        });
        if (outcome.confirmed) api.toast('Milestone cancelled.', 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise, dueAt, onPending? } */
    async function confirmReclaim(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Take the money back?',
            description: 'The due date and the 48-hour grace period have passed. The full amount returns to your wallet and the milestone closes.',
            summary: milestoneRows(m, [
                { label: 'Due', value: m.dueAt ? api.formatWhen(m.dueAt) : '' },
                { label: 'Returns to', value: 'Your wallet' }
            ]),
            confirmLabel: `Take back ${amount}`,
            tone: 'danger',
            onConfirm: (_, { idempotencyKey }) =>
                pendingWhile(m, 'Returning…', () => post(`/api/milestones/${m.id}/reclaim`, {}, idempotencyKey))
        });
        if (outcome.confirmed) api.toast(`${amount} returned to your wallet.`, 'success');
        return outcome;
    }

    /* ---- read-only drawers ---- */

    function formatBytes(bytes) {
        const n = Number(bytes || 0);
        if (n < 1024) return `${n} ${n === 1 ? 'byte' : 'bytes'}`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    }

    /** Names longer than max are cut in the middle so the extension survives. */
    function middleTruncate(text, max) {
        const value = String(text || '');
        const limit = max || 32;
        if (value.length <= limit) return value;
        const keep = limit - 1;
        const head = Math.ceil(keep / 2);
        return `${value.slice(0, head)}…${value.slice(value.length - (keep - head))}`;
    }

    /** Summary rows and a download link for the latest deliverable on a milestone or dispute row. */
    function deliverableBlock(row) {
        const node = el('div', 'list');
        node.appendChild(summaryList([
            { label: 'File', value: row.latestDeliverableName },
            { label: 'Size', value: formatBytes(row.latestDeliverableSizeBytes) },
            { label: 'Type', value: row.latestDeliverableContentType },
            { label: 'Uploaded', value: api.formatWhen(row.latestDeliverableUploadedAt) },
            { label: 'Checksum (SHA-256)', value: row.latestDeliverableSha256, mono: true, block: true }
        ]));
        const link = el('a', 'btn btn--neutral btn--lg', 'Download file');
        link.href = `${api.contextPath}/api/deliverables/${Number(row.latestDeliverableId)}/download`;
        node.appendChild(link);
        return node;
    }

    function deliverableDetails(row) {
        drawer({ title: 'Deliverable', content: deliverableBlock(row) });
    }

    function disputeEntry(d) {
        const node = el('section', 'list');
        const head = el('div', 'section-head');
        head.appendChild(el('h3', 'section-title', d.status === 'OPEN' ? 'Open dispute' : 'Decided dispute'));
        const badge = el('span');
        badge.innerHTML = api.statusBadge(d.status);
        head.appendChild(badge);
        const outcomes = { RELEASE: 'Paid to the freelancer', REFUND: 'Returned to the client' };
        node.append(head, summaryList([
            { label: 'Opened by', value: d.openedByName },
            { label: 'Opened', value: api.formatWhen(d.openedAt) },
            { label: 'Reason', value: d.reason, block: true },
            { label: 'Outcome', value: d.resolution ? outcomes[d.resolution] : 'Waiting for an arbitrator. The money stays locked.' },
            { label: 'Decided by', value: d.resolvedByName },
            { label: 'Decided', value: d.resolvedAt ? api.formatWhen(d.resolvedAt) : '' },
            { label: 'Arbitrator notes', value: d.notes, block: true }
        ]));
        return node;
    }

    /** m: { id }. Loads GET /api/milestones/{id}/disputes into a drawer. */
    function disputeDetails(m) {
        const content = el('div', 'list');
        const load = async () => {
            content.replaceChildren(skeleton(4));
            try {
                const disputes = await api.request(`/api/milestones/${m.id}/disputes`);
                if (!disputes.length) {
                    content.replaceChildren(emptyState({
                        title: 'No disputes',
                        body: 'Nobody has disputed this milestone.'
                    }));
                    return;
                }
                content.replaceChildren(...disputes.map(disputeEntry));
                if (disputes[0].latestDeliverableId) {
                    content.append(el('h3', 'section-title', 'Latest deliverable'), deliverableBlock(disputes[0]));
                }
            } catch (err) {
                content.replaceChildren(emptyState({
                    title: 'Could not load the dispute',
                    body: err.message,
                    actionLabel: 'Try again',
                    onAction: load
                }));
            }
        };
        drawer({ title: 'Dispute details', content });
        load();
    }

    /* ---- small helpers ---- */

    /** Pending state for a button that is not inside a dialog. */
    async function withBusy(target, task) {
        if (target.getAttribute('aria-busy') === 'true') return undefined;
        target.setAttribute('aria-busy', 'true');
        target.disabled = true;
        try {
            return await task();
        } finally {
            target.removeAttribute('aria-busy');
            // A control that is write-locked stays disabled, with its reason.
            target.disabled = Boolean(lockedReason && target.hasAttribute('data-write'));
        }
    }

    /** options: { title, body, actionLabel, onAction, extra?: Node } */
    function emptyState(options) {
        const node = el('div', 'empty-state');
        node.appendChild(el('h3', 'empty-state__title', options.title));
        if (options.body) node.appendChild(el('p', 'empty-state__body', options.body));
        if (options.extra) node.appendChild(options.extra);
        if (options.actionLabel && options.onAction) {
            const action = button(options.actionLabel, 'btn btn--neutral');
            action.addEventListener('click', options.onAction);
            node.appendChild(action);
        }
        return node;
    }

    function skeleton(rows) {
        const node = el('div', 'skeleton-stack');
        node.setAttribute('role', 'status');
        node.setAttribute('aria-label', 'Loading');
        for (let i = 0; i < (rows || 3); i += 1) node.appendChild(el('span', 'skeleton'));
        return node;
    }

    /** A contract card placeholder: same height as the real one, with a four-dot stepper bar. */
    function skeletonCard() {
        const node = el('div', 'panel skeleton-card');
        node.setAttribute('role', 'status');
        node.setAttribute('aria-label', 'Loading');
        node.innerHTML = '<span class="skeleton skeleton--title"></span><span class="skeleton"></span>'
            + '<div class="skeleton-steps"><span class="skeleton skeleton--dot"></span><span class="skeleton skeleton--dot"></span>'
            + '<span class="skeleton skeleton--dot"></span><span class="skeleton skeleton--dot"></span></div>'
            + '<span class="skeleton skeleton--short"></span>';
        return node;
    }

    /** A table placeholder with the same row height as a real one. */
    function skeletonTable(rows, columns) {
        const node = el('div', 'skeleton-table');
        node.setAttribute('role', 'status');
        node.setAttribute('aria-label', 'Loading');
        for (let r = 0; r < (rows || 6); r += 1) {
            const row = el('div', 'skeleton-table__row');
            for (let c = 0; c < (columns || 4); c += 1) row.appendChild(el('span', 'skeleton'));
            node.appendChild(row);
        }
        return node;
    }

    /** Static pages can place a stepper without writing JS: <div data-stepper="FUNDED" data-delivered></div>. */
    function initDeclarative() {
        document.querySelectorAll('[data-stepper]').forEach(host => {
            host.replaceChildren(stepper(host.getAttribute('data-stepper'), {
                hasDeliverable: host.hasAttribute('data-delivered'),
                pendingLabel: host.getAttribute('data-pending-label') || ''
            }));
        });
    }

    /* ======================================================= AppShell (v2.1) */

    /** Sidebar wallet figure. paise: a number, or null when it could not be loaded. Updates in place. */
    function setWalletBadge(paise) {
        const value = document.querySelector('[data-wallet-badge-value]');
        if (!value) return;
        const text = paise === null || paise === undefined ? '—' : api.formatInr(paise);
        if (value.textContent !== text) value.textContent = text;
        value.title = paise === null || paise === undefined ? 'Could not load the wallet' : '';
    }

    /** Below 1024 px the sidebar is a slide-over drawer: scrim, Escape, focus in and back, page inert. */
    function initShell() {
        const sidebar = document.getElementById('app-sidebar');
        if (!sidebar) return;
        const opener = document.querySelector('[data-sidebar-open]');
        const scrim = document.querySelector('.sidebar-scrim');
        const behind = Array.from(document.querySelectorAll('.app-topbar, .app-shell__main'));
        const desktop = window.matchMedia('(min-width: 1024px)');

        const setOpen = open => {
            if ((sidebar.dataset.open === 'true') === open) return;
            sidebar.dataset.open = String(open);
            if (scrim) scrim.hidden = !open;
            if (opener) opener.setAttribute('aria-expanded', String(open));
            behind.forEach(node => { node.inert = open; });
            if (open) {
                document.documentElement.setAttribute('data-drawer-open', '');
                sidebar.setAttribute('role', 'dialog');
                sidebar.setAttribute('aria-modal', 'true');
                const first = sidebar.querySelector('.sidebar__close') || sidebar.querySelector('a, button');
                if (first) first.focus();
            } else {
                document.documentElement.removeAttribute('data-drawer-open');
                sidebar.removeAttribute('role');
                sidebar.removeAttribute('aria-modal');
                if (opener && !desktop.matches) opener.focus();
            }
        };

        if (opener) opener.addEventListener('click', () => setOpen(true));
        document.querySelectorAll('[data-sidebar-close]').forEach(node => node.addEventListener('click', () => setOpen(false)));
        sidebar.addEventListener('keydown', event => {
            if (event.key === 'Escape' && sidebar.dataset.open === 'true') {
                event.stopPropagation();
                setOpen(false);
            }
        });
        // A link inside the drawer navigates; close first so the next page never opens covered.
        sidebar.addEventListener('click', event => {
            if (event.target.closest('a[href]') && !desktop.matches) setOpen(false);
        });
        desktop.addEventListener('change', () => { if (desktop.matches) setOpen(false); });

        if (document.querySelector('[data-wallet-badge-value]') && !document.querySelector('[data-wallet-feed]')) {
            api.request('/api/wallet')
                .then(wallet => setWalletBadge(wallet.balancePaise))
                .catch(() => setWalletBadge(null));
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        initDeclarative();
        initPasswordFields();
        initMediaFrames();
        initSessionGuard();
        initOfflineBar();
        initShell();
    });

    window.EscrowUi = {
        dialog,
        drawer,
        confirmFund,
        confirmApprove,
        disputeReason,
        resolveDispute,
        confirmCancel,
        confirmReclaim,
        deliverableDetails,
        disputeDetails,
        formatBytes,
        middleTruncate,
        withBusy,
        emptyState,
        skeleton,
        skeletonCard,
        skeletonTable,
        summaryList,
        stepper,
        stepperHtml,
        stepperPending,
        nextCue,
        nextCueHtml,
        contractProgressHtml,
        statTileHtml,
        healthBanner,
        healthStrip,
        setWalletBadge,
        filterChips,
        switchControl,
        disclosureHtml,
        radioCard,
        initMediaFrames,
        lockWrites,
        showSessionChanged,
        publishSession
    };
})();
