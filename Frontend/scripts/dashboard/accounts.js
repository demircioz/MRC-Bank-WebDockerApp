// scripts/dashboard/accounts.js — Gestion des comptes bancaires

window.dashboardAccounts = [];

async function loadAccounts() {
    const accountsList = document.getElementById('accounts-list');
    const sourceSelect = document.getElementById('compte-source');
    const userId = localStorage.getItem('user_id');

    try {
        accountsList.innerHTML = '<p class="loading">⏳ Chargement...</p>';

        const response = await APIClient.get(`/api/accounts/${userId}`);
        const accounts = response.accounts || [];

        window.dashboardAccounts = accounts;
        accountsList.innerHTML = '';

        if (accounts.length === 0) {
            accountsList.innerHTML = '<p class="text-muted">💡 Vous n\'avez pas encore de compte. Créez-en un pour commencer.</p>';
            sourceSelect.innerHTML = '<option value="" disabled selected>Choisir un compte source</option>';
            buildDestinationDropdown();
            return;
        }

        accounts.forEach(account => accountsList.appendChild(createAccountElement(account)));

        sourceSelect.innerHTML = '<option value="" disabled selected>Choisir un compte source</option>';
        accounts.forEach(account => {
            const option = document.createElement('option');
            option.value = account.id;
            option.textContent = `${account.type_compte} — ${account.iban.substring(0, 4)}... (${Formatter.formatCurrency(account.solde)})`;
            sourceSelect.appendChild(option);
        });

        buildDestinationDropdown();

    } catch (error) {
        accountsList.innerHTML = '<p class="text-muted">⚠️ Erreur lors du chargement des comptes</p>';
        NotificationManager.showError(error.message);
    }
}

function createAccountElement(account) {
    const item = document.createElement('div');
    item.className = 'account-item';
    item.dataset.accountId = account.id;
    item.innerHTML = `
        <div class="account-left">
            <div class="account-type">🏦 ${account.type_compte}</div>
            <div class="account-number">${Formatter.formatIBAN(account.iban)}</div>
        </div>
        <div class="account-balance">${Formatter.formatCurrency(account.solde)}</div>
    `;
    item.addEventListener('click', () => selectAccount(account.id, item));
    return item;
}

function selectAccount(accountId, element) {
    document.querySelectorAll('.account-item').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');

    const account = (window.dashboardAccounts || []).find(a => a.id == accountId);
    if (account) showIBANBanner(account);

    loadAccountTransactions(accountId);
}

function showIBANBanner(account) {
    const banner = document.getElementById('iban-banner');
    const ibanText = document.getElementById('iban-banner-text');
    ibanText.textContent = `${account.type_compte} — ${Formatter.formatIBAN(account.iban)}`;
    banner.classList.remove('hidden');
}

function copySelectedIBAN() {
    const account = (window.dashboardAccounts || []).find(
        a => a.id == document.querySelector('.account-item.selected')?.dataset.accountId
    );
    if (!account) return;
    navigator.clipboard.writeText(account.iban).then(() => {
        NotificationManager.showSuccess('📋 IBAN copié !');
    });
}

async function handleCreateAccount(e) {
    e.preventDefault();

    const accountType = document.getElementById('account-type').value;
    const description = document.getElementById('account-description').value.trim();
    const userId      = parseInt(localStorage.getItem('user_id'));

    try {
        await APIClient.post('/api/accounts', {
            user_id:      userId,
            account_type: accountType,
            description:  description || null
        });

        NotificationManager.showSuccess('✅ Compte créé avec succès !');
        ModalManager.closeModal('modal-account');
        document.getElementById('form-account').reset();
        loadAccounts();

    } catch (error) {
        NotificationManager.showError(error.message);
    }
}
