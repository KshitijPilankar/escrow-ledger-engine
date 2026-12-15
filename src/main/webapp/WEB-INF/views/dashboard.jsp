<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ include file="fragments/header.jspf" %>

<main class="page">
    <div class="page-header">
        <div>
            <h1 class="page-title"><c:out value="${currentUserRole}" /> Workspace</h1>
            <p class="page-subtitle">
                Signed in as <c:out value="${currentUserName}" /> (<c:out value="${currentUserEmail}" />)
            </p>
        </div>
        <button id="refresh-dashboard-btn" type="button" class="btn btn--quiet">Refresh</button>
    </div>

    <c:if test="${currentUserRole eq 'CLIENT' or currentUserRole eq 'FREELANCER'}">
        <div class="wallet-grid">
            <section class="panel panel--stack" aria-labelledby="wallet-balance-title">
                <h2 id="wallet-balance-title" class="section-title">Wallet balance</h2>
                <div id="wallet-balance-card" class="money money--lg"><span class="skeleton"></span></div>
                <p class="section-note">Settled funds are credited to your internal INR wallet.</p>
            </section>
            <section class="panel panel--stack" aria-labelledby="wallet-entries-title">
                <div class="section-head">
                    <h2 id="wallet-entries-title" class="section-title">Recent wallet entries</h2>
                    <span class="section-note">Append-only double-entry</span>
                </div>
                <div id="wallet-entries-container" class="table-wrap"></div>
            </section>
        </div>
    </c:if>

    <c:if test="${currentUserRole eq 'CLIENT'}">
        <section class="panel panel--stack" aria-labelledby="new-contract-title">
            <h2 id="new-contract-title" class="section-title">New contract</h2>
            <form id="create-contract-form" class="form-grid form-grid--contract">
                <div class="field">
                    <label for="contract-freelancer-email" class="field__label">Freelancer email</label>
                    <input id="contract-freelancer-email" class="input" type="email" required
                           placeholder="freelancer@escrow.test">
                </div>
                <div class="field">
                    <label for="contract-title" class="field__label">Contract title</label>
                    <input id="contract-title" class="input" type="text" required maxlength="160"
                           placeholder="Landing page and API integration">
                </div>
                <div class="field">
                    <label for="contract-review-hours" class="field__label">Review window (hours)</label>
                    <input id="contract-review-hours" class="input" type="number" min="1" value="72" required>
                </div>
                <p class="alert form-grid__full" role="alert" hidden></p>
                <div class="form-grid__actions">
                    <button type="submit" class="btn btn--neutral btn--lg">Create contract</button>
                </div>
            </form>
        </section>
    </c:if>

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
                <h2 id="demo-title" class="section-title">Demo fast-forward</h2>
                <span class="demo-tag">DEV ONLY</span>
            </div>
            <p class="section-note">Expire a deadline to show auto-release or overdue reclaim.</p>
            <div id="admin-fastforward-container" class="list"></div>
        </section>
    </c:if>

    <c:if test="${currentUserRole ne 'ARBITRATOR'}">
        <section class="section" aria-labelledby="contracts-title">
            <h2 id="contracts-title" class="section-title">Contracts and milestones</h2>
            <div id="contracts-container" class="list"></div>
        </section>
    </c:if>
</main>

<script src="${pageContext.request.contextPath}/js/dashboard.js"></script>
<%@ include file="fragments/footer.jspf" %>
