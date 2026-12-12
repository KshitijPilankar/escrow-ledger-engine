<%@ include file="fragments/header.jspf" %>

<main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-100">
                <c:out value="${currentUserRole}" /> Workspace
            </h1>
            <p class="text-sm text-slate-400">
                Signed in as <c:out value="${currentUserName}" /> (<c:out value="${currentUserEmail}" />)
            </p>
        </div>
        <button id="refresh-dashboard-btn" type="button"
                class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer">
            Refresh Data
        </button>
    </div>

    <c:if test="${currentUserRole eq 'CLIENT' or currentUserRole eq 'FREELANCER'}">
        <section class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Wallet Balance</div>
                <div id="wallet-balance-card" class="text-3xl font-bold font-mono text-emerald-400">₹0.00</div>
                <div class="text-xs text-slate-400">
                    Settled funds are credited directly to your internal INR wallet.
                </div>
            </div>
            <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div class="flex items-center justify-between">
                    <h2 class="text-sm font-semibold text-slate-200">Recent Wallet Entries</h2>
                    <span class="text-xs text-slate-400">Append-only double-entry</span>
                </div>
                <div id="wallet-entries-container" class="overflow-x-auto text-xs">
                    <p class="text-slate-500">Loading wallet entries...</p>
                </div>
            </div>
        </section>
    </c:if>

    <c:if test="${currentUserRole eq 'CLIENT'}">
        <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 class="text-base font-semibold text-slate-100">Create New Contract</h2>
            <form id="create-contract-form" class="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                    <label for="contract-freelancer-email" class="block text-xs font-medium text-slate-300 mb-1">
                        Freelancer Email
                    </label>
                    <input id="contract-freelancer-email" type="email" required placeholder="freelancer@escrow.test"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div class="md:col-span-2">
                    <label for="contract-title" class="block text-xs font-medium text-slate-300 mb-1">
                        Contract Title
                    </label>
                    <input id="contract-title" type="text" required maxlength="160" placeholder="Landing Page &amp; API Integration"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div class="flex gap-2 items-end">
                    <div class="w-28">
                        <label for="contract-review-hours" class="block text-xs font-medium text-slate-300 mb-1">
                            Review (h)
                        </label>
                        <input id="contract-review-hours" type="number" min="1" value="72" required
                               class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500">
                    </div>
                    <button type="submit"
                            class="flex-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition cursor-pointer">
                        Create
                    </button>
                </div>
            </form>
        </section>
    </c:if>

    <c:if test="${currentUserRole eq 'ARBITRATOR'}">
        <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div class="flex items-center justify-between">
                <h2 class="text-base font-semibold text-slate-100">Open Disputes Queue</h2>
                <span class="text-xs text-slate-400">All-or-nothing settlement (RELEASE or REFUND)</span>
            </div>
            <div id="arbitrator-disputes-container" class="space-y-4">
                <p class="text-sm text-slate-500">Loading open disputes...</p>
            </div>
        </section>
    </c:if>

    <c:if test="${currentUserRole eq 'ADMIN' and isDevProfile}">
        <section class="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 class="text-base font-semibold text-amber-300">Viva Demo Fast-Forward (Dev Profile)</h2>
                    <p class="text-xs text-slate-400">
                        Expire deadlines on SUBMITTED or FUNDED milestones to demonstrate Auto-Release and Overdue Reclaim.
                    </p>
                </div>
                <span class="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    DEV ONLY
                </span>
            </div>
            <div id="admin-fastforward-container" class="space-y-3">
                <p class="text-sm text-slate-500">Loading active milestones...</p>
            </div>
        </section>
    </c:if>

    <c:if test="${currentUserRole ne 'ARBITRATOR'}">
        <section class="space-y-4">
            <div class="flex items-center justify-between">
                <h2 class="text-base font-semibold text-slate-100">Contracts &amp; Milestones</h2>
            </div>
            <div id="contracts-container" class="space-y-4">
                <p class="text-sm text-slate-500">Loading contracts...</p>
            </div>
        </section>
    </c:if>
</main>

<script src="${pageContext.request.contextPath}/js/dashboard.js"></script>
<%@ include file="fragments/footer.jspf" %>
