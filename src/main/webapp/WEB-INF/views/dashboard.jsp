<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageTitle" value="Dashboard" />
<c:set var="activePage" value="dashboard" />
<%@ include file="fragments/header.jspf" %>

<main id="main-content" class="page" data-workspace="<c:out value='${currentUserRole}'/> Workspace" data-wallet-feed>
    <div class="page-header">
        <div>
            <h1 class="page-title">Your workspace</h1>
            <p class="page-subtitle">
                Signed in as <c:out value="${currentUserName}" />,
                <c:choose>
                    <c:when test="${currentUserRole eq 'CLIENT'}">client</c:when>
                    <c:when test="${currentUserRole eq 'FREELANCER'}">freelancer</c:when>
                    <c:when test="${currentUserRole eq 'ARBITRATOR'}">arbitrator</c:when>
                    <c:otherwise>admin</c:otherwise>
                </c:choose>
            </p>
        </div>
        <button id="refresh-dashboard-btn" type="button" class="btn btn--quiet">Refresh</button>
    </div>

    <%-- KpiStrip (v2.1, protected anchor). Three figures per role, computed in dashboard.js from the wallet,
         contracts and disputes the page already loads. No backend change. --%>
    <dl id="kpi-strip" class="kpi-strip" aria-label="Money at a glance">
        <c:choose>
            <c:when test="${currentUserRole eq 'CLIENT'}">
            <div class="kpi-card" data-kpi="wallet" data-tone="neutral">
                <dt class="kpi-card__label">Wallet balance</dt>
                <dd class="kpi-card__value money" id="wallet-balance-card" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Refunds land here. Locking a milestone is paid through the payment gateway, not from this balance.</dd>
            </div>
            <div class="kpi-card" data-kpi="locked" data-tone="locked">
                <dt class="kpi-card__label">Locked in escrow</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting your milestones&hellip;</dd>
            </div>
            <div class="kpi-card" data-kpi="settled" data-tone="settled">
                <dt class="kpi-card__label">Released to freelancers</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting your milestones&hellip;</dd>
            </div>
            </c:when>
            <c:when test="${currentUserRole eq 'FREELANCER'}">
            <div class="kpi-card" data-kpi="wallet" data-tone="neutral">
                <dt class="kpi-card__label">Wallet balance</dt>
                <dd class="kpi-card__value money" id="wallet-balance-card" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Released payments land here.</dd>
            </div>
            <div class="kpi-card" data-kpi="locked" data-tone="locked">
                <dt class="kpi-card__label">Locked for you</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting your milestones&hellip;</dd>
            </div>
            <div class="kpi-card" data-kpi="settled" data-tone="settled">
                <dt class="kpi-card__label">Released to you</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting your milestones&hellip;</dd>
            </div>
            </c:when>
            <c:when test="${currentUserRole eq 'ARBITRATOR'}">
            <div class="kpi-card" data-kpi="open" data-tone="disputed">
                <dt class="kpi-card__label">Open disputes</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Each decision sends the full amount to one side.</dd>
            </div>
            <div class="kpi-card" data-kpi="waiting" data-tone="locked">
                <dt class="kpi-card__label">Waiting for a decision</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Held in escrow until you decide.</dd>
            </div>
            <div class="kpi-card" data-kpi="oldest" data-tone="neutral">
                <dt class="kpi-card__label">Oldest open dispute</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting the queue&hellip;</dd>
            </div>
            </c:when>
            <c:otherwise>
            <div class="kpi-card" data-kpi="locked" data-tone="locked">
                <dt class="kpi-card__label">Locked in escrow</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Across every contract.</dd>
            </div>
            <div class="kpi-card" data-kpi="disputed" data-tone="disputed">
                <dt class="kpi-card__label">In dispute</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Waiting for an arbitrator.</dd>
            </div>
            <div class="kpi-card" data-kpi="settled" data-tone="settled">
                <dt class="kpi-card__label">Settled</dt>
                <dd class="kpi-card__value money" data-kpi-value><span class="skeleton"></span><span class="sr-only">Loading</span></dd>
                <dd class="kpi-card__note" data-kpi-note>Counting every milestone&hellip;</dd>
            </div>
            </c:otherwise>
        </c:choose>
    </dl>

    <c:if test="${currentUserRole eq 'ARBITRATOR'}">
        <section class="section" aria-labelledby="disputes-title">
            <div class="section-head">
                <h2 id="disputes-title" class="section-title">Open disputes</h2>
                <span class="section-note">Each decision sends the full amount to one side</span>
            </div>
            <div id="arbitrator-disputes-container" class="list"></div>
        </section>
    </c:if>

    <c:if test="${currentUserRole eq 'ADMIN' and isDevProfile}">
        <section class="panel panel--stack panel--demo" aria-labelledby="demo-title">
            <div class="section-head">
                <h2 id="demo-title" class="section-title">Fast-forward a deadline</h2>
                <span class="demo-tag">Dev only</span>
            </div>
            <p class="section-note">Skip ahead in time to show automatic payment or an overdue take-back.</p>
            <div id="admin-fastforward-container" class="list"></div>
        </section>
    </c:if>

    <c:if test="${currentUserRole ne 'ARBITRATOR'}">
        <section class="section" aria-labelledby="contracts-title">
            <h2 id="contracts-title" class="section-title">Contracts and milestones</h2>
        <c:if test="${currentUserRole eq 'CLIENT'}">
            <details id="new-contract" class="disclosure new-contract">
                <summary><h3 class="section-title">New contract</h3></summary>
                <form id="create-contract-form" class="form-grid form-grid--contract" data-write novalidate>
                    <div class="field">
                        <label for="contract-freelancer-email" class="field__label">Freelancer&rsquo;s email</label>
                        <input id="contract-freelancer-email" class="input" type="email" required autocomplete="off"
                               placeholder="priya@example.com" aria-describedby="contract-freelancer-email-error">
                        <p id="contract-freelancer-email-error" class="field__error" hidden></p>
                    </div>
                    <div class="field">
                        <label for="contract-title" class="field__label">Contract title</label>
                        <input id="contract-title" class="input" type="text" required maxlength="160"
                               placeholder="Landing page and API integration">
                    </div>
                    <div class="field">
                        <label for="contract-review-hours" class="field__label">Review window (hours)</label>
                        <input id="contract-review-hours" class="input" type="number" min="1" value="72" required
                               aria-describedby="contract-review-hours-hint">
                        <span id="contract-review-hours-hint" class="field__hint">After this, delivered work is paid automatically.</span>
                    </div>
                    <p class="alert form-grid__full" role="alert" hidden></p>
                    <div class="form-grid__actions">
                        <button type="submit" class="btn btn--primary btn--lg">Create contract</button>
                    </div>
                </form>
            </details>
        </c:if>
            <div id="contracts-container" class="list"></div>
        </section>
    </c:if>

    <c:if test="${currentUserRole eq 'CLIENT' or currentUserRole eq 'FREELANCER'}">
        <section class="panel panel--stack" aria-labelledby="wallet-entries-title">
            <div class="section-head">
                <h2 id="wallet-entries-title" class="section-title">Recent wallet activity</h2>
                <button id="wallet-view-all" type="button" class="link-action" hidden>View all</button>
            </div>
            <div id="wallet-entries-container" class="table-wrap"></div>
        </section>
    </c:if>
</main>

<script src="${pageContext.request.contextPath}/js/dashboard.js"></script>
<%@ include file="fragments/footer.jspf" %>
