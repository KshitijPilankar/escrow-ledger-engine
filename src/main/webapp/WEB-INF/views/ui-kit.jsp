<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageTitle" value="UI kit" />
<%@ include file="fragments/header.jspf" %>

<main id="main-content" class="page">
    <div class="page-header">
        <div>
            <p class="eyebrow">Dev only</p>
            <h1 class="page-title">UI kit</h1>
            <p class="page-subtitle">Every primitive in every state. This route does not exist in production.</p>
        </div>
    </div>
    <nav class="kit-toc" aria-label="Components">
        <a href="#kit-buttons">Buttons</a>
        <a href="#kit-radio">RadioCard</a>
        <a href="#kit-password">PasswordField</a>
        <a href="#kit-stepper">Stepper</a>
        <a href="#kit-cue">NextCue</a>
        <a href="#kit-progress">ContractProgress</a>
        <a href="#kit-health">HealthBanner</a>
        <a href="#kit-tiles">StatTile</a>
        <a href="#kit-chips">FilterChips</a>
        <a href="#kit-switch">Switch</a>
        <a href="#kit-disclosure">Disclosure</a>
        <a href="#kit-media">MediaFrame</a>
        <a href="#kit-flow">FlowSteps</a>
        <a href="#kit-bars">Status bars</a>
        <a href="#kit-dev">DevRoleSwitcher</a>
        <a href="#kit-feedback">Empty, loading, toast</a>
        <a href="#kit-dialogs">Dialogs</a>
        <a href="#kit-format">formatWhen, NameBook</a>
    </nav>

    <section id="kit-buttons" class="kit-section" aria-labelledby="kit-buttons-title">
        <div class="kit-section__head">
            <h2 id="kit-buttons-title" class="kit-section__title">Buttons</h2>
            <p class="kit-section__note">One solid button per action group: primary to go or create, settle when money moves, danger when it cannot be undone.</p>
        </div>
        <div class="kit-states kit-states--2">
            <div class="kit-state"><p class="kit-state__label">Default</p>
                <div class="kit-row">
                    <button type="button" class="btn btn--primary btn--lg">Create contract</button>
                    <button type="button" class="btn btn--settle btn--lg">Lock ₹45,000.00</button>
                    <button type="button" class="btn btn--danger btn--lg">Take back the money</button>
                    <button type="button" class="btn btn--neutral">Refresh</button>
                    <button type="button" class="btn btn--quiet">Cancel milestone</button>
                </div></div>
            <div class="kit-state"><p class="kit-state__label">Disabled with a reason</p>
                <div class="kit-row">
                    <button type="button" class="btn btn--neutral" disabled aria-describedby="kit-why">Take the money back</button>
                    <span id="kit-why" class="action-note">Unlocks 22 Dec, 6:00 pm, 48 hours after the due date.</span>
                </div></div>
            <div class="kit-state"><p class="kit-state__label">Busy</p>
                <div class="kit-row">
                    <button type="button" class="btn btn--primary btn--lg" aria-busy="true" disabled>Create contract</button>
                    <button type="button" class="btn btn--settle btn--lg" aria-busy="true" disabled>Lock funds</button>
                </div></div>
            <div class="kit-state"><p class="kit-state__label">Click to see the busy state</p>
                <div class="kit-row"><button id="kit-busy-demo" type="button" class="btn btn--neutral">Hold for 2 seconds</button></div></div>
        </div>
    </section>

    <section id="kit-radio" class="kit-section" aria-labelledby="kit-radio-title">
        <div class="kit-section__head">
            <h2 id="kit-radio-title" class="kit-section__title">RadioCard</h2>
            <p class="kit-section__note">Arrow keys move between cards; the whole card is the target.</p>
        </div>
        <div class="kit-states kit-states--2">
            <div class="kit-state"><p class="kit-state__label">Unchecked and checked</p><div id="kit-radio-host" class="radio-cards"></div></div>
            <div class="kit-state"><p class="kit-state__label">With an error</p>
                <fieldset class="field" aria-describedby="kit-radio-error">
                    <legend class="field__label">I am a</legend>
                    <div id="kit-radio-error-host" class="radio-cards"></div>
                    <p id="kit-radio-error" class="field__error">Choose Client or Freelancer.</p>
                </fieldset></div>
        </div>
    </section>

    <section id="kit-password" class="kit-section" aria-labelledby="kit-password-title">
        <div class="kit-section__head">
            <h2 id="kit-password-title" class="kit-section__title">PasswordField</h2>
            <p class="kit-section__note">Show and Hide toggle. Hidden by default, never autofilled with demo values.</p>
        </div>
        <div class="kit-states kit-states--2">
            <div class="kit-state"><p class="kit-state__label">Default with a hint</p>
                <c:set var="pw_id" value="kit-pw-1" />
                <c:set var="pw_label" value="Password" />
                <c:set var="pw_autocomplete" value="new-password" />
                <c:set var="pw_hint" value="At least 8 characters" />
                <%@ include file="fragments/password-field.jspf" %>
            </div>
            <div class="kit-state"><p class="kit-state__label">Error</p>
                <c:set var="pw_id" value="kit-pw-2" />
                <c:set var="pw_label" value="Password" />
                <c:set var="pw_autocomplete" value="current-password" />
                <c:remove var="pw_hint" />
                <%@ include file="fragments/password-field.jspf" %>
            </div>
        </div>
    </section>

    <section id="kit-stepper" class="kit-section" aria-labelledby="kit-stepper-title">
        <div class="kit-section__head">
            <h2 id="kit-stepper-title" class="kit-section__title">Stepper</h2>
            <p class="kit-section__note">Four steps, horizontal from 640px, vertical below. Disputed, Refunded and Cancelled are end-caps. Every state has a word, never colour alone.</p>
        </div>
        <div id="kit-stepper-host" class="kit-states"></div>
    </section>

    <section id="kit-cue" class="kit-section" aria-labelledby="kit-cue-title">
        <div class="kit-section__head"><h2 id="kit-cue-title" class="kit-section__title">NextCue</h2></div>
        <div id="kit-cue-host" class="kit-states"></div>
    </section>

    <section id="kit-progress" class="kit-section" aria-labelledby="kit-progress-title">
        <div class="kit-section__head"><h2 id="kit-progress-title" class="kit-section__title">ContractProgress</h2></div>
        <div id="kit-progress-host" class="kit-states kit-states--2"></div>
    </section>

    <section id="kit-healthstrip" class="kit-section" aria-labelledby="kit-healthstrip-title">
        <div class="kit-section__head">
            <h2 id="kit-healthstrip-title" class="kit-section__title">HealthStrip (v2.1)</h2>
            <p class="kit-section__note">Admin inspector, top of the page. Updates in place; announces only a verdict change.</p>
        </div>
        <div id="kit-healthstrip-host" class="kit-states"></div>
    </section>

    <section id="kit-kpi" class="kit-section" aria-labelledby="kit-kpi-title">
        <div class="kit-section__head">
            <h2 id="kit-kpi-title" class="kit-section__title">KpiCard (v2.1)</h2>
            <p class="kit-section__note">Dashboard strip. Loading, ideal, empty, huge value, error.</p>
        </div>
        <dl id="kit-kpi-host" class="kpi-strip"></dl>
    </section>

    <section id="kit-health" class="kit-section" aria-labelledby="kit-health-title">
        <div class="kit-section__head"><h2 id="kit-health-title" class="kit-section__title">HealthBanner</h2></div>
        <div id="kit-health-host" class="kit-states"></div>
    </section>

    <section id="kit-tiles" class="kit-section" aria-labelledby="kit-tiles-title">
        <div class="kit-section__head"><h2 id="kit-tiles-title" class="kit-section__title">StatTile</h2></div>
        <div id="kit-tiles-host" class="tile-grid"></div>
    </section>

    <section id="kit-chips" class="kit-section" aria-labelledby="kit-chips-title">
        <div class="kit-section__head"><h2 id="kit-chips-title" class="kit-section__title">FilterChips</h2></div>
        <div id="kit-chips-host" class="kit-row"></div>
    </section>

    <section id="kit-switch" class="kit-section" aria-labelledby="kit-switch-title">
        <div class="kit-section__head"><h2 id="kit-switch-title" class="kit-section__title">Switch</h2></div>
        <div id="kit-switch-host" class="kit-row"></div>
    </section>

    <section id="kit-disclosure" class="kit-section" aria-labelledby="kit-disclosure-title">
        <div class="kit-section__head"><h2 id="kit-disclosure-title" class="kit-section__title">Disclosure</h2></div>
        <div id="kit-disclosure-host" class="kit-states kit-states--2"></div>
    </section>

    <section id="kit-media" class="kit-section" aria-labelledby="kit-media-title">
        <div class="kit-section__head">
            <h2 id="kit-media-title" class="kit-section__title">MediaFrame</h2>
            <p class="kit-section__note">A reserved 16:9 box, so the page does not shift when the video arrives.</p>
        </div>
        <div class="kit-frame"><%@ include file="fragments/media-frame.jspf" %></div>
    </section>

    <section id="kit-flow" class="kit-section" aria-labelledby="kit-flow-title">
        <div class="kit-section__head"><h2 id="kit-flow-title" class="kit-section__title">FlowSteps</h2></div>
        <%@ include file="fragments/flow-steps.jspf" %>
    </section>

    <section id="kit-bars" class="kit-section" aria-labelledby="kit-bars-title">
        <div class="kit-section__head">
            <h2 id="kit-bars-title" class="kit-section__title">SessionChangedBar and OfflineBar</h2>
            <p class="kit-section__note">The real bars appear under the nav and turn write buttons off with a reason. The previews below are the same markup.</p>
        </div>
        <div id="kit-bars-host" class="kit-states"></div>
        <div class="kit-row">
            <button id="kit-show-session" type="button" class="btn btn--neutral">Show the real session bar</button>
            <button id="kit-show-offline" type="button" class="btn btn--neutral">Go offline</button>
            <button id="kit-hide-offline" type="button" class="btn btn--neutral">Come back online</button>
        </div>
    </section>

    <section id="kit-dev" class="kit-section" aria-labelledby="kit-dev-title">
        <div class="kit-section__head">
            <h2 id="kit-dev-title" class="kit-section__title">DevRoleSwitcher</h2>
            <p class="kit-section__note">The amber bar at the very top of this page. One click signs in as a seeded role. Other open tabs show the session bar. It is only rendered in the dev profile.</p>
        </div>
    </section>

    <section id="kit-feedback" class="kit-section" aria-labelledby="kit-feedback-title">
        <div class="kit-section__head"><h2 id="kit-feedback-title" class="kit-section__title">Empty, loading and toast</h2></div>
        <div id="kit-feedback-host" class="kit-states kit-states--2"></div>
        <div class="kit-row">
            <button type="button" class="btn btn--neutral" data-kit-toast="success">Success toast</button>
            <button type="button" class="btn btn--neutral" data-kit-toast="error">Error toast</button>
            <button type="button" class="btn btn--neutral" data-kit-toast="info">Info toast</button>
        </div>
    </section>

    <section id="kit-dialogs" class="kit-section" aria-labelledby="kit-dialogs-title">
        <div class="kit-section__head">
            <h2 id="kit-dialogs-title" class="kit-section__title">Dialogs and drawer</h2>
            <p class="kit-section__note">Nothing here talks to the server. The failing confirm shows how a failed action keeps the dialog open.</p>
        </div>
        <div class="kit-row">
            <button type="button" class="btn btn--neutral" data-kit-dialog="settle">Confirm money action</button>
            <button type="button" class="btn btn--neutral" data-kit-dialog="fail">Confirm that fails</button>
            <button type="button" class="btn btn--neutral" data-kit-dialog="choice">Dialog with choices</button>
            <button type="button" class="btn btn--neutral" data-kit-dialog="drawer">Drawer</button>
        </div>
    </section>

    <section id="kit-format" class="kit-section" aria-labelledby="kit-format-title">
        <div class="kit-section__head"><h2 id="kit-format-title" class="kit-section__title">formatWhen and NameBook</h2></div>
        <div id="kit-format-host" class="kit-states kit-states--2"></div>
    </section>
</main>

<script src="${pageContext.request.contextPath}/js/ui-kit.js"></script>
<%@ include file="fragments/footer.jspf" %>
