<%@ include file="fragments/header.jspf" %>

<main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-100">Live Ledger &amp; Audit Inspector</h1>
            <p class="text-sm text-slate-400">
                Read-only double-entry ledger, account balances, and AOP audit trail (auto-refreshes every 3s)
            </p>
        </div>
        <div class="flex items-center gap-3">
            <span id="inspector-last-updated" class="text-xs font-mono text-slate-400">Polling...</span>
            <button id="inspector-refresh-btn" type="button"
                    class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer">
                Refresh Now
            </button>
        </div>
    </div>

    <c:if test="${currentUserRole eq 'ADMIN'}">
        <section class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div id="health-unbalanced-card"
                 class="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
                <div>
                    <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Unbalanced Transactions
                    </div>
                    <div class="text-xs text-slate-500 mt-1">Sum of ledger entries != 0</div>
                </div>
                <div id="health-unbalanced-count" class="text-3xl font-bold font-mono text-slate-300">—</div>
            </div>

            <div id="health-drift-card"
                 class="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
                <div>
                    <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Balance Drift Accounts
                    </div>
                    <div class="text-xs text-slate-500 mt-1">Account balance != sum of entries</div>
                </div>
                <div id="health-drift-count" class="text-3xl font-bold font-mono text-slate-300">—</div>
            </div>
        </section>
    </c:if>

    <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-slate-100">Accounts &amp; Balances</h2>
            <span class="text-xs text-slate-400">
                <c:choose>
                    <c:when test="${currentUserRole eq 'ADMIN'}">All Gateway, Escrow &amp; Wallet Accounts</c:when>
                    <c:otherwise>Your Wallet &amp; Contract Escrow Accounts</c:otherwise>
                </c:choose>
            </span>
        </div>
        <div id="inspector-accounts-container" class="overflow-x-auto text-xs">
            <p class="text-slate-500">Loading accounts...</p>
        </div>
    </section>

    <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-slate-100">Append-Only Double-Entry Ledger</h2>
            <span class="text-xs text-slate-400">Each row pairs Debit (&minus;) and Credit (+) entries</span>
        </div>
        <div id="inspector-ledger-container" class="overflow-x-auto text-xs">
            <p class="text-slate-500">Loading ledger...</p>
        </div>
    </section>

    <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-slate-100">AOP Audit Trail</h2>
            <span class="text-xs text-slate-400">Immutable state transitions</span>
        </div>
        <div id="inspector-audit-container" class="overflow-x-auto text-xs">
            <p class="text-slate-500">Loading audit log...</p>
        </div>
    </section>
</main>

<script src="${pageContext.request.contextPath}/js/inspector.js"></script>
<%@ include file="fragments/footer.jspf" %>
