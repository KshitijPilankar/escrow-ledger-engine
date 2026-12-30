/* Sign in and create account. One view, two modes. Typed input is never cleared by an error. */
document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const MESSAGES = {
        email: 'Enter an email like name@example.com.',
        password: 'Enter your password.',
        passwordShort: 'Use at least 8 characters.',
        passwordLong: 'Use 72 characters or fewer.',
        name: 'Enter your full name.',
        role: 'Choose Client or Freelancer.',
        network: 'We could not reach the server. Your details are still here. Try again.',
        other: 'The server did not complete that. Your details are still here. Try again in a moment.'
    };

    function formAlert(form, message) {
        const alert = form.querySelector('.alert');
        alert.textContent = message || '';
        alert.hidden = !message;
    }

    /** Shows or clears the message under a field and marks the control invalid for assistive tech. */
    function fieldError(control, message) {
        const error = document.getElementById(`${control.id}-error`);
        if (error) {
            error.textContent = message || '';
            error.hidden = !message;
        }
        control.setAttribute('aria-invalid', message ? 'true' : 'false');
        return !message;
    }

    function showMode(mode) {
        const register = mode === 'register';
        loginForm.hidden = register;
        registerForm.hidden = !register;
        tabLogin.setAttribute('aria-pressed', String(!register));
        tabRegister.setAttribute('aria-pressed', String(register));
        window.history.replaceState(null, '', `${api.contextPath}/${register ? 'register' : 'login'}`);
        // The server titles the page on load; switching mode in place has to keep the title true.
        document.title = `${register ? 'Create Account' : 'Sign In'} — Milestone Escrow`;
    }

    tabLogin.addEventListener('click', () => showMode('login'));
    // Sign-up needs an emailed code, which only the React form asks for
    tabRegister.addEventListener('click', () => { window.location.href = `${api.contextPath}/app/register`; });

    /* ---- validation: on blur and on submit, never while the user is still typing ---- */

    const checks = {
        'login-email': v => (EMAIL_PATTERN.test(v) ? '' : MESSAGES.email),
        'login-password': v => (v ? '' : MESSAGES.password),
        'reg-name': v => (v ? '' : MESSAGES.name),
        'reg-email': v => (EMAIL_PATTERN.test(v) ? '' : MESSAGES.email),
        'reg-password': v => (v.length < 8 ? MESSAGES.passwordShort : (v.length > 72 ? MESSAGES.passwordLong : ''))
    };

    function validate(control) {
        const check = checks[control.id];
        if (!check) return true;
        // Passwords are taken exactly as typed; everything else is trimmed.
        const value = control.id.endsWith('password') ? control.value : control.value.trim();
        return fieldError(control, check(value));
    }

    Object.keys(checks).forEach(id => {
        const control = document.getElementById(id);
        control.addEventListener('blur', () => { if (control.value) validate(control); });
        control.addEventListener('input', () => { if (control.getAttribute('aria-invalid') === 'true') validate(control); });
    });

    /** Server and network failures, in the words of docs/screens/auth.md. */
    function showFailure(form, err, focusId) {
        if (err.code === 'INVALID_CREDENTIALS') {
            formAlert(form, err.message);
            document.getElementById('login-password').focus();
        } else if (err.code === 'EMAIL_EXISTS') {
            const email = document.getElementById('reg-email');
            const error = document.getElementById('reg-email-error');
            error.textContent = `${err.message} `;
            const switchLink = document.createElement('button');
            switchLink.type = 'button';
            switchLink.className = 'link-action';
            switchLink.textContent = 'Sign in';
            switchLink.addEventListener('click', () => {
                document.getElementById('login-email').value = email.value.trim();
                showMode('login');
                document.getElementById('login-password').focus();
            });
            error.appendChild(switchLink);
            error.hidden = false;
            email.setAttribute('aria-invalid', 'true');
            email.focus();
        } else if (err.code === 'NETWORK_ERROR') {
            formAlert(form, MESSAGES.network);
        } else if (err.code === 'VALIDATION_ERROR' || err.code === 'INVALID_INPUT') {
            formAlert(form, err.message);
        } else {
            formAlert(form, MESSAGES.other);
        }
        if (focusId && err.code === 'VALIDATION_ERROR') document.getElementById(focusId)?.focus();
    }

    /** Busy submit button; a failure stays on the form with the typed input intact. */
    function onSubmit(form, ids, task) {
        form.addEventListener('submit', e => {
            e.preventDefault();
            formAlert(form, '');
            const invalid = ids.map(id => document.getElementById(id)).filter(control => !validate(control));
            if (!registerRoleOk(form) || invalid.length) {
                (invalid[0] || form.querySelector('.radio-card__input'))?.focus();
                return;
            }
            ui.withBusy(form.querySelector('[type="submit"]'), async () => {
                try {
                    await task();
                } catch (err) {
                    showFailure(form, err);
                }
            });
        });
    }

    function registerRoleOk(form) {
        if (form !== registerForm) return true;
        const error = document.getElementById('reg-role-error');
        const chosen = registerForm.querySelector('input[name="reg-role"]:checked');
        error.textContent = chosen ? '' : MESSAGES.role;
        error.hidden = Boolean(chosen);
        return Boolean(chosen);
    }

    registerForm.querySelectorAll('input[name="reg-role"]').forEach(radio => {
        radio.addEventListener('change', () => registerRoleOk(registerForm));
    });

    onSubmit(loginForm, ['login-email', 'login-password'], async () => {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const user = await api.request('/api/auth/login', { method: 'POST', idempotent: false, body: { email, password } });
        api.setCsrfToken(user.csrfToken);
        ui.publishSession({ userId: user.id, name: user.fullName, role: user.role });
        window.location.href = `${api.contextPath}/dashboard`;
    });

    onSubmit(registerForm, ['reg-name', 'reg-email', 'reg-password'], async () => {
        const fullName = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const role = registerForm.querySelector('input[name="reg-role"]:checked').value;
        await api.request('/api/auth/register', {
            method: 'POST',
            idempotent: false,
            body: { fullName, email, password, role }
        });
        api.toast('Account created. Sign in to continue.', 'success');
        registerForm.reset();
        document.getElementById('login-email').value = email;
        document.getElementById('login-password').value = '';
        showMode('login');
        document.getElementById('login-password').focus();
    });
});
