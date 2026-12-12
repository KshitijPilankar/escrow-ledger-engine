<%@ include file="fragments/header.jspf" %>

<main class="flex-1 flex items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-md space-y-6">
        <div class="text-center space-y-2">
            <div class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-lg font-bold">
                ME
            </div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-100">Milestone Escrow</h1>
            <p class="text-sm text-slate-400">Double-entry escrow ledger &amp; milestone settlement</p>
        </div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div class="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
                <button id="tab-login" type="button"
                        class="py-2 rounded-lg text-sm font-medium transition cursor-pointer ${authMode == 'register' ? 'text-slate-400 hover:text-slate-200' : 'bg-slate-800 text-white'}">
                    Sign In
                </button>
                <button id="tab-register" type="button"
                        class="py-2 rounded-lg text-sm font-medium transition cursor-pointer ${authMode == 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'}">
                    Create Account
                </button>
            </div>

            <form id="login-form" class="space-y-4 ${authMode == 'register' ? 'hidden' : ''}">
                <div>
                    <label for="login-email" class="block text-xs font-medium text-slate-300 mb-1.5">Email</label>
                    <input id="login-email" type="email" required autocomplete="email"
                           placeholder="client@escrow.test"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div>
                    <label for="login-password" class="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                    <input id="login-password" type="password" required autocomplete="current-password"
                           placeholder="••••••••"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <button type="submit"
                        class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition cursor-pointer">
                    Sign In
                </button>
            </form>

            <form id="register-form" class="space-y-4 ${authMode == 'register' ? '' : 'hidden'}">
                <div>
                    <label for="reg-name" class="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                    <input id="reg-name" type="text" required maxlength="120"
                           placeholder="Aarav Mehta"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div>
                    <label for="reg-email" class="block text-xs font-medium text-slate-300 mb-1.5">Email</label>
                    <input id="reg-email" type="email" required autocomplete="email"
                           placeholder="you@example.com"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div>
                    <label for="reg-password" class="block text-xs font-medium text-slate-300 mb-1.5">Password (8–72 chars)</label>
                    <input id="reg-password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"
                           placeholder="Minimum 8 characters"
                           class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                </div>
                <div>
                    <label for="reg-role" class="block text-xs font-medium text-slate-300 mb-1.5">Account Role</label>
                    <select id="reg-role"
                            class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500">
                        <option value="CLIENT">CLIENT (Hire &amp; Fund Milestones)</option>
                        <option value="FREELANCER">FREELANCER (Deliver &amp; Get Paid)</option>
                    </select>
                </div>
                <button type="submit"
                        class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition cursor-pointer">
                    Create Account
                </button>
            </form>
        </div>

        <c:if test="${isDevProfile}">
            <div class="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold uppercase tracking-wider text-amber-400">
                        Dev Profile Quick-Fill (Viva Demo)
                    </span>
                    <span class="text-[11px] text-slate-400">Click to fill login</span>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" data-quick-email="client@escrow.test" data-quick-pass="Client@1234"
                            class="quick-fill-btn text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition cursor-pointer">
                        <div class="text-xs font-semibold text-sky-300">CLIENT</div>
                        <div class="text-[11px] text-slate-400 truncate">client@escrow.test</div>
                    </button>
                    <button type="button" data-quick-email="freelancer@escrow.test" data-quick-pass="Freelancer@1234"
                            class="quick-fill-btn text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition cursor-pointer">
                        <div class="text-xs font-semibold text-emerald-300">FREELANCER</div>
                        <div class="text-[11px] text-slate-400 truncate">freelancer@escrow.test</div>
                    </button>
                    <button type="button" data-quick-email="arbitrator@escrow.test" data-quick-pass="Arbitrator@1234"
                            class="quick-fill-btn text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition cursor-pointer">
                        <div class="text-xs font-semibold text-rose-300">ARBITRATOR</div>
                        <div class="text-[11px] text-slate-400 truncate">arbitrator@escrow.test</div>
                    </button>
                    <button type="button" data-quick-email="admin@escrow.test" data-quick-pass="Admin@1234"
                            class="quick-fill-btn text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition cursor-pointer">
                        <div class="text-xs font-semibold text-amber-300">ADMIN</div>
                        <div class="text-[11px] text-slate-400 truncate">admin@escrow.test</div>
                    </button>
                </div>
            </div>
        </c:if>
    </div>
</main>

<script src="${pageContext.request.contextPath}/js/auth.js"></script>
<%@ include file="fragments/footer.jspf" %>
