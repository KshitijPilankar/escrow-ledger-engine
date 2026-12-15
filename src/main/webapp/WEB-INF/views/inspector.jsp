<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ include file="fragments/header.jspf" %>

<main class="page">
    <div class="page-header">
        <div>
            <h1 class="page-title">Live Ledger &amp; Audit Inspector</h1>
            <p class="page-subtitle">Read-only ledger, balances and audit trail. Refreshes every 3 seconds.</p>
        </div>
        <div class="action-bar">
            <span id="inspector-last-updated" class="section-note tabular">Loading…</span>
            <button id="inspector-refresh-btn" type="button" class="btn btn--quiet">Refresh now</button>
        </div>
    </div>

    <c:if test="${currentUserRole eq 'ADMIN'}">
        <div class="stat-grid">
            <section id="health-unbalanced-card" class="panel stat">
                <div>
                    <h2 class="section-title">Unbalanced transactions</h2>
                    <p class="section-note">Entries that do not sum to zero</p>
                    <span id="health-unbalanced-verdict" class="stat__verdict">Checking…</span>
                </div>
                <div id="health-unbalanced-count" class="stat__value tabular">—</div>
            </section>
            <section id="health-drift-card" class="panel stat">
                <div>
                    <h2 class="section-title">Balance drift accounts</h2>
                    <p class="section-note">Balance differs from the sum of entries</p>
                    <span id="health-drift-verdict" class="stat__verdict">Checking…</span>
                </div>
                <div id="health-drift-count" class="stat__value tabular">—</div>
            </section>
        </div>
    </c:if>

    <section class="panel panel--stack">
        <div class="section-head">
            <h2 class="section-title">Accounts and balances</h2>
            <span class="section-note">
                <c:choose>
                    <c:when test="${currentUserRole eq 'ADMIN'}">All gateway, escrow and wallet accounts</c:when>
                    <c:otherwise>Your wallet and contract escrow accounts</c:otherwise>
                </c:choose>
            </span>
        </div>
        <div id="inspector-accounts-container" class="table-wrap"></div>
    </section>

    <section class="panel panel--stack">
        <div class="section-head">
            <h2 class="section-title">Append-only double-entry ledger</h2>
            <span class="section-note">Each row is one debit and one matching credit</span>
        </div>
        <div id="inspector-ledger-container" class="table-wrap"></div>
    </section>

    <section class="panel panel--stack">
        <div class="section-head">
            <h2 class="section-title">Audit trail</h2>
            <span class="section-note">Immutable state transitions</span>
        </div>
        <div id="inspector-audit-container" class="table-wrap"></div>
    </section>
</main>

<script src="${pageContext.request.contextPath}/js/inspector.js"></script>
<%@ include file="fragments/footer.jspf" %>
