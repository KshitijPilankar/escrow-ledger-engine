<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageDescription" value="Sign in to Milestone Escrow or create an account." />
<%@ include file="fragments/header.jspf" %>

<main class="auth">
    <div class="auth__column">
        <div class="auth__head">
            <span class="app-brand__mark" aria-hidden="true">ME</span>
            <h1 class="page-title">Milestone Escrow</h1>
            <p class="auth__lede">Lock the payment first. Get on with the work.</p>
        </div>

        <div class="panel panel--stack">
            <div class="segmented" role="group" aria-label="Sign in or create an account">
                <button id="tab-login" type="button" aria-pressed="${authMode == 'register' ? 'false' : 'true'}">Sign in</button>
                <button id="tab-register" type="button" aria-pressed="${authMode == 'register' ? 'true' : 'false'}">Create account</button>
            </div>

            <form id="login-form" class="form-stack" novalidate ${authMode == 'register' ? 'hidden' : ''}>
                <div class="field">
                    <label for="login-email" class="field__label">Email</label>
                    <input id="login-email" class="input" type="email" required autocomplete="email"
                           placeholder="you@example.com" aria-describedby="login-email-error">
                    <p id="login-email-error" class="field__error" hidden></p>
                </div>
                <c:set var="pw_id" value="login-password" />
                <c:set var="pw_label" value="Password" />
                <c:set var="pw_autocomplete" value="current-password" />
                <%@ include file="fragments/password-field.jspf" %>
                <p class="alert" role="alert" hidden></p>
                <button type="submit" class="btn btn--primary btn--lg">Sign in</button>
            </form>

            <form id="register-form" class="form-stack" novalidate ${authMode == 'register' ? '' : 'hidden'}>
                <div class="field">
                    <label for="reg-name" class="field__label">Full name</label>
                    <input id="reg-name" class="input" type="text" required maxlength="120" autocomplete="name"
                           placeholder="Aarav Mehta" aria-describedby="reg-name-error">
                    <p id="reg-name-error" class="field__error" hidden></p>
                </div>
                <div class="field">
                    <label for="reg-email" class="field__label">Email</label>
                    <input id="reg-email" class="input" type="email" required autocomplete="email"
                           placeholder="you@example.com" aria-describedby="reg-email-error">
                    <p id="reg-email-error" class="field__error" hidden></p>
                </div>
                <c:set var="pw_id" value="reg-password" />
                <c:set var="pw_label" value="Password" />
                <c:set var="pw_autocomplete" value="new-password" />
                <c:set var="pw_hint" value="At least 8 characters" />
                <%@ include file="fragments/password-field.jspf" %>
                <fieldset class="field" aria-describedby="reg-role-error">
                    <legend class="field__label">I am a</legend>
                    <div class="radio-cards">
                        <label class="radio-card">
                            <input class="radio-card__input" type="radio" name="reg-role" value="CLIENT">
                            <span class="radio-card__body">
                                <span class="radio-card__title">Client</span>
                                <span class="radio-card__detail">I am hiring and paying for work</span>
                            </span>
                            <span class="radio-card__mark" aria-hidden="true"></span>
                        </label>
                        <label class="radio-card">
                            <input class="radio-card__input" type="radio" name="reg-role" value="FREELANCER">
                            <span class="radio-card__body">
                                <span class="radio-card__title">Freelancer</span>
                                <span class="radio-card__detail">I deliver work and get paid</span>
                            </span>
                            <span class="radio-card__mark" aria-hidden="true"></span>
                        </label>
                    </div>
                    <p id="reg-role-error" class="field__error" hidden></p>
                </fieldset>
                <p class="form-note">Arbitrator and admin accounts are set up by the platform.</p>
                <p class="alert" role="alert" hidden></p>
                <button type="submit" class="btn btn--primary btn--lg">Create account</button>
            </form>
        </div>

        <p class="auth__foot"><a class="link" href="${pageContext.request.contextPath}/">What is Milestone Escrow?</a></p>
    </div>
</main>

<script src="${pageContext.request.contextPath}/js/auth.js"></script>
<%@ include file="fragments/footer.jspf" %>
