<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageTitle" value="Ledger Inspector" />
<c:set var="activePage" value="inspector" />
<%@ include file="fragments/header.jspf" %>

<main id="main-content" class="page">
    <div class="page-header">
        <div>
            <h1 class="page-title">Live Ledger &amp; Audit Inspector</h1>
            <p class="page-subtitle">Read-only view of where every rupee is and why it moved. Updates every 3 seconds.</p>
        </div>
        <div class="action-bar">
            <span id="inspector-last-updated" class="section-note tabular" role="status">Loading&hellip;</span>
            <button id="inspector-refresh-btn" type="button" class="btn btn--quiet">Refresh now</button>
        </div>
    </div>

    <details class="disclosure">
        <summary>How to read this page</summary>
        <div class="disclosure__body">
            <ol class="explainer-list">
                <li>Every movement is recorded as one amount going from one account to another.</li>
                <li>An account&rsquo;s balance is the sum of its entries.</li>
                <li>Entries are never edited or deleted, so what you see is the whole history.</li>
            </ol>
            <c:if test="${currentUserRole ne 'ADMIN'}">
                <p class="explainer">You see your own wallet, your milestone escrows and your own activity. The administrator sees everything.</p>
            </c:if>
        </div>
    </details>

    <div id="inspector-stale" class="status-bar status-bar--stale" role="status" hidden></div>

    <c:if test="${currentUserRole eq 'ADMIN'}">
        <section class="section" aria-label="Ledger health">
            <div id="health-banner-host"></div>
            <div id="health-tiles" class="tile-grid"></div>
        </section>
    </c:if>

    <nav class="anchor-nav" aria-label="On this page">
        <span>On this page:</span>
        <a href="#accounts">Accounts</a>
        <a href="#money-trail">Money trail</a>
        <a href="#audit-trail">Audit trail</a>
    </nav>

    <section id="accounts" class="panel panel--stack" aria-labelledby="accounts-title">
        <div class="toolbar">
            <div>
                <h2 id="accounts-title" class="section-title">Accounts and balances</h2>
                <p class="section-note">
                    <c:choose>
                        <c:when test="${currentUserRole eq 'ADMIN'}">Every gateway, escrow and wallet account.</c:when>
                        <c:otherwise>Your wallet and the escrow accounts for your milestones.</c:otherwise>
                    </c:choose>
                </p>
            </div>
            <div id="accounts-filter-host"></div>
        </div>
        <div id="inspector-accounts-container" class="table-wrap"></div>
        <c:if test="${currentUserRole eq 'ADMIN'}">
            <p class="section-note">The gateway funds escrow, so it shows the total paid in as a negative.</p>
        </c:if>
    </section>

    <section id="money-trail" class="panel panel--stack" aria-labelledby="trail-title">
        <div class="toolbar">
            <div>
                <h2 id="trail-title" class="section-title">Money trail</h2>
                <p class="section-note">Each row is one movement of money. Rows are never changed.</p>
            </div>
            <div id="accounting-switch-host"></div>
        </div>
        <div id="inspector-ledger-container" class="table-wrap table-wrap--scroll"></div>
        <div id="inspector-ledger-more" class="table-more" hidden></div>
    </section>

    <section id="audit-trail" class="panel panel--stack" aria-labelledby="audit-title">
        <div>
            <h2 id="audit-title" class="section-title">Audit trail</h2>
            <p class="section-note">Who changed what, and when. Nothing here can be edited.</p>
        </div>
        <div id="inspector-audit-container" class="table-wrap table-wrap--scroll"></div>
        <div id="inspector-audit-more" class="table-more" hidden></div>
    </section>
</main>

<script src="${pageContext.request.contextPath}/js/inspector.js"></script>
<%@ include file="fragments/footer.jspf" %>
