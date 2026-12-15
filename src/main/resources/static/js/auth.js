document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    function showError(form, message) {
        const alert = form.querySelector('.alert');
        alert.textContent = message || '';
        alert.hidden = !message;
    }

    function showMode(mode) {
        const register = mode === 'register';
        loginForm.hidden = register;
        registerForm.hidden = !register;
        tabLogin.setAttribute('aria-pressed', String(!register));
        tabRegister.setAttribute('aria-pressed', String(register));
    }

    /** Busy submit button; a failure stays on the form with the typed input intact. */
    function onSubmit(form, task, fallbackMessage) {
        form.addEventListener('submit', e => {
            e.preventDefault();
            showError(form, '');
            ui.withBusy(form.querySelector('[type="submit"]'), async () => {
                try {
                    await task();
                } catch (err) {
                    showError(form, err.message || fallbackMessage);
                }
            });
        });
    }

    tabLogin.addEventListener('click', () => showMode('login'));
    tabRegister.addEventListener('click', () => showMode('register'));

    document.querySelectorAll('.quick-fill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            showMode('login');
            showError(loginForm, '');
            document.getElementById('login-email').value = btn.dataset.quickEmail || '';
            document.getElementById('login-password').value = btn.dataset.quickPass || '';
            api.toast(`Filled ${btn.dataset.quickEmail}`, 'info');
        });
    });

    onSubmit(loginForm, async () => {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        await api.request('/api/auth/login', { method: 'POST', idempotent: false, body: { email, password } });
        window.location.href = `${api.contextPath}/dashboard`;
    }, 'Sign in failed');

    onSubmit(registerForm, async () => {
        const fullName = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const role = document.getElementById('reg-role').value;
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
    }, 'Registration failed');
});
