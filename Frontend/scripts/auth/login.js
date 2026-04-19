// scripts/auth/login.js — Page de connexion

function togglePassword(inputId, btn) {
    const input = document.getElementById(inputId);
    input.type = input.type === 'password' ? 'text' : 'password';
    btn.textContent = input.type === 'password' ? '👁️' : '🙈';
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    if (!form) return;

    ['username', 'password'].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.addEventListener('focus', () => {
            document.getElementById('login-error')?.classList.add('hidden');
            FormValidator.clearFieldError(id);
        });
    });

    form.addEventListener('submit', handleLogin);
});

async function handleLogin(e) {
    e.preventDefault();

    const email    = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const errorEl  = document.getElementById('login-error');
    const btn      = document.getElementById('login-btn');

    btn.disabled = true;
    btn.textContent = '⏳ Connexion...';

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('user_id',    data.user_id);
            localStorage.setItem('username',   data.username || 'Utilisateur');
            localStorage.setItem('full_name',  `${data.firstname} ${data.name}`.trim());
            localStorage.setItem('bank_token', data.token);
            window.location.href = 'dashboard.html';
        } else {
            errorEl.textContent = data.detail || 'Email ou mot de passe incorrect.';
            errorEl.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = '🔐 Se connecter';
        }
    } catch (error) {
        errorEl.textContent = 'Impossible de contacter le serveur.';
        errorEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = '🔐 Se connecter';
    }
}
