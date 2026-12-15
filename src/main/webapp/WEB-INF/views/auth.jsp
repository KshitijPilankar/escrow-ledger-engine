<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ include file="fragments/header.jspf" %>

<main class="auth">
    <div class="auth__column">
        <div class="auth__head">
            <span class="app-brand__mark" aria-hidden="true">ME</span>
            <h1 class="page-title">Milestone Escrow</h1>
            <p class="page-subtitle">Double-entry escrow ledger &amp; milestone settlement</p>
        </div>

        <div class="panel panel--stack">
            <div class="segmented" role="group" aria-label="Sign in or create an account">
                <button id="tab-login" type="button" aria-pressed="${authMode == 'register' ? 'false' : 'true'}">Sign In</button>
                <button id="tab-register" type="button" aria-pressed="${authMode == 'register' ? 'true' : 'false'}">Create Account</button>
            </div>

            <form id="login-form" class="form-stack" ${authMode == 'register' ? 'hidden' : ''}>
                <div class="field">
                    <label for="login-email" class="field__label">Email</label>
                    <input id="login-email" class="input" type="email" required autocomplete="email"
                           placeholder="client@escrow.test">
                </div>
                <div class="field">
                    <label for="login-password" class="field__label">Password</label>
                    <input id="login-password" class="input" type="password" required autocomplete="current-password"
                           placeholder="••••••••">
                </div>
                <p class="alert" role="alert" hidden></p>
                <button type="submit" class="btn btn--neutral btn--lg">Sign In</button>
            </form>

            <form id="register-form" class="form-stack" ${authMode == 'register' ? '' : 'hidden'}>
                <div class="field">
                    <label for="reg-name" class="field__label">Full name</label>
                    <input id="reg-name" class="input" type="text" required maxlength="120" autocomplete="name"
                           placeholder="Aarav Mehta">
                </div>
                <div class="field">
                    <label for="reg-email" class="field__label">Email</label>
                    <input id="reg-email" class="input" type="email" required autocomplete="email"
                           placeholder="you@example.com">
                </div>
                <div class="field">
                    <label for="reg-password" class="field__label">Password</label>
                    <input id="reg-password" class="input" type="password" required minlength="8" maxlength="72"
                           autocomplete="new-password" aria-describedby="reg-password-hint">
                    <span id="reg-password-hint" class="field__hint">8–72 characters</span>
                </div>
                <div class="field">
                    <label for="reg-role" class="field__label">Account role</label>
                    <select id="reg-role" class="input">
                        <option value="CLIENT">Client (hire and fund milestones)</option>
                        <option value="FREELANCER">Freelancer (deliver and get paid)</option>
                    </select>
                </div>
                <p class="alert" role="alert" hidden></p>
                <button type="submit" class="btn btn--neutral btn--lg">Create Account</button>
            </form>
        </div>

        <c:if test="${isDevProfile}">
            <div class="panel panel--stack panel--demo">
                <div class="section-head">
                    <h2 class="section-title">Demo quick-fill</h2>
                    <span class="demo-tag">DEV ONLY</span>
                </div>
                <div class="quick-fill">
                    <button type="button" class="btn btn--quiet quick-fill-btn"
                            data-quick-email="client@escrow.test" data-quick-pass="Client@1234">
                        Client<small>client@escrow.test</small>
                    </button>
                    <button type="button" class="btn btn--quiet quick-fill-btn"
                            data-quick-email="freelancer@escrow.test" data-quick-pass="Freelancer@1234">
                        Freelancer<small>freelancer@escrow.test</small>
                    </button>
                    <button type="button" class="btn btn--quiet quick-fill-btn"
                            data-quick-email="arbitrator@escrow.test" data-quick-pass="Arbitrator@1234">
                        Arbitrator<small>arbitrator@escrow.test</small>
                    </button>
                    <button type="button" class="btn btn--quiet quick-fill-btn"
                            data-quick-email="admin@escrow.test" data-quick-pass="Admin@1234">
                        Admin<small>admin@escrow.test</small>
                    </button>
                </div>
            </div>
        </c:if>
    </div>
</main>

<script src="${pageContext.request.contextPath}/js/auth.js"></script>
<%@ include file="fragments/footer.jspf" %>
