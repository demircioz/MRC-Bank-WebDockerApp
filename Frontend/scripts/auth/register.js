// scripts/auth/register.js — Page d'inscription

function selectCivilite(value, btn) {
    document.getElementById('civilite').value = value;
    document.querySelectorAll('.civilite-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

function togglePassword(inputId, btn) {
    const input = document.getElementById(inputId);
    input.type = input.type === 'password' ? 'text' : 'password';
    btn.textContent = input.type === 'password' ? '👁️' : '🙈';
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('register-form');
    if (!form) return;

    form.querySelectorAll('input, select').forEach(input => {
        input.addEventListener('focus', () => {
            document.getElementById('error-message')?.classList.add('hidden');
            FormValidator.clearFieldError(input.id);
        });
    });

    document.getElementById('password').addEventListener('input', updatePasswordStrength);
    document.getElementById('password').addEventListener('change', validatePasswordMatch);
    document.getElementById('confirm-password').addEventListener('change', validatePasswordMatch);

    form.addEventListener('submit', handleRegister);
});

function updatePasswordStrength() {
    const password = document.getElementById('password').value;
    let strength = 0;
    if (password.length >= 8)          strength++;
    if (password.length >= 12)         strength++;
    if (/[A-Z]/.test(password))        strength++;
    if (/[0-9]/.test(password))        strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;

    const bar  = document.querySelector('.strength-bar');
    const text = document.getElementById('strengthText');
    bar.className = 'strength-bar';

    if (strength <= 1)      { bar.classList.add('weak');   text.textContent = '🔴 Mot de passe faible'; }
    else if (strength <= 3) { bar.classList.add('medium'); text.textContent = '🟡 Mot de passe moyen'; }
    else                    { bar.classList.add('strong'); text.textContent = '🟢 Mot de passe fort'; }
}

function validatePasswordMatch() {
    const password        = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    if (confirmPassword && password !== confirmPassword) {
        FormValidator.showFieldError('confirm-password', '❌ Les mots de passe ne correspondent pas');
    } else {
        FormValidator.clearFieldError('confirm-password');
    }
}

async function handleRegister(e) {
    e.preventDefault();

    const formData = {
        civilite:         document.getElementById('civilite').value,
        firstname:        document.getElementById('firstname').value.trim(),
        name:             document.getElementById('name').value.trim(),
        email:            document.getElementById('email').value.trim().toLowerCase(),
        username:         document.getElementById('username').value.trim(),
        password:         document.getElementById('password').value,
        confirm_password: document.getElementById('confirm-password').value,
        terms:            document.getElementById('terms').checked
    };

    if (!validateRegisterForm(formData)) return;

    const errorDiv   = document.getElementById('error-message');
    const errorText  = document.getElementById('error-text');
    const registerBtn = document.getElementById('register-btn');

    registerBtn.disabled    = true;
    registerBtn.textContent = '⏳ Inscription en cours...';

    try {
        await APIClient.post('/api/auth/register', {
            civilite:  formData.civilite,
            firstname: formData.firstname,
            name:      formData.name,
            email:     formData.email,
            username:  formData.username,
            password:  formData.password
        });

        NotificationManager.showSuccess('✅ Inscription réussie ! Redirection vers la connexion...');
        setTimeout(() => { window.location.href = 'login.html'; }, 2000);

    } catch (error) {
        registerBtn.disabled    = false;
        registerBtn.textContent = '🚀 Créer mon compte';
        errorText.textContent   = error.message || 'Une erreur est survenue lors de l\'inscription';
        errorDiv.classList.remove('hidden');
    }
}

function validateRegisterForm(data) {
    let hasError = false;

    const checks = [
        { field: 'firstname',        test: data.firstname?.length >= 2,                    msg: 'Le prénom doit contenir au moins 2 caractères' },
        { field: 'name',             test: data.name?.length >= 2,                         msg: 'Le nom doit contenir au moins 2 caractères' },
        { field: 'email',            test: FormValidator.validateEmail(data.email),         msg: 'Adresse email invalide' },
        { field: 'username',         test: FormValidator.validateUsername(data.username),   msg: 'Nom d\'utilisateur : 3-20 caractères alphanumériques' },
        { field: 'password',         test: FormValidator.validatePassword(data.password),   msg: 'Le mot de passe doit contenir au moins 8 caractères' },
        { field: 'confirm-password', test: data.password === data.confirm_password,         msg: '❌ Les mots de passe ne correspondent pas' },
        { field: 'terms',            test: data.terms,                                      msg: 'Vous devez accepter les conditions d\'utilisation' },
    ];

    checks.forEach(({ field, test, msg }) => {
        if (!test) { FormValidator.showFieldError(field, msg); hasError = true; }
        else        FormValidator.clearFieldError(field);
    });

    return !hasError;
}
