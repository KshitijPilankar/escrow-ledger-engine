document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    function showMode(mode) {
        if (mode === 'register') {
            loginForm.classList.add('hidden');
            registerForm.classList.remove('hidden');
            tabRegister.classList.add('bg-slate-800', 'text-white');
            tabRegister.classList.remove('text-slate-400');
            tabLogin.classList.remove('bg-slate-800', 'text-white');
            tabLogin.classList.add('text-slate-400');
        } else {
            registerForm.classList.add('hidden');
            loginForm.classList.remove('hidden');
            tabLogin.classList.add('bg-slate-800', 'text-white');
            tabLogin.classList.remove('text-slate-400');
            tabRegister.classList.remove('bg-slate-800', 'text-white');
            tabRegister.classList.add('text-slate-400');
        }
    }

    tabLogin.addEventListener('click', () => showMode('login'));
    tabRegister.addEventListener('click', () => showMode('register'));

    document.querySelectorAll('.quick-fill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            showMode('login');
            document.getElementById('login-email').value = btn.dataset.quickEmail || '';
            document.getElementById('login-password').value = btn.dataset.quickPass || '';
            api.toast(`Filled ${btn.dataset.quickEmail}`, 'info');
        });
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        try {
            await api.request('/api/auth/login', {
                method: 'POST',
                idempotent: false,
                body: { email, password }
            });
            window.location.href = `${api.contextPath}/dashboard`;
        } catch (err) {
            api.toast(err.message || 'Sign in failed', 'error');
        }
    });

    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fullName = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const role = document.getElementById('reg-role').value;
        try {
            await api.request('/api/auth/register', {
                method: 'POST',
                idempotent: false,
                body: { fullName, email, password, role }
            });
            api.toast('Account created! Please sign in.', 'success');
            document.getElementById('login-email').value = email;
            document.getElementById('login-password').value = '';
            showMode('login');
        } catch (err) {
            api.toast(err.message || 'Registration failed', 'error');
        }
    });
});
