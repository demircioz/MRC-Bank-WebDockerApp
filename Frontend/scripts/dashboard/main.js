// scripts/dashboard/main.js — Initialisation, transactions, déconnexion

document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    initDashboard();
});


async function initDashboard() {
    await loadUserInfo();

    loadAccounts();
    loadBeneficiaries();
    loadTransactions();

    setupEventListeners();

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal.active').forEach(m => ModalManager.closeModal(m.id));
        }
    });
}

async function loadUserInfo() {
    let username = localStorage.getItem('username');
    let fullName = localStorage.getItem('full_name');

    if (!fullName || fullName === username) {
        try {
            const data = await APIClient.get('/api/auth/me');
            username = data.username;
            fullName = `${data.firstname} ${data.name}`.trim();
            localStorage.setItem('username', username);
            localStorage.setItem('full_name', fullName);
        } catch (e) {
            fullName = username || 'Utilisateur';
        }
    }

    const firstName = (fullName || '').split(' ')[0] || username || 'Utilisateur';
    document.getElementById('user-fullname').textContent = fullName || username;
    document.getElementById('username-display').textContent = '@' + (username || 'utilisateur');
    document.getElementById('header-firstname').textContent = fullName || firstName;
    document.getElementById('card-holder-name').textContent = (fullName || username || '').toUpperCase();
}

function setupEventListeners() {
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    document.getElementById('transfer-form').addEventListener('submit', handleTransferSubmit);

    document.getElementById('btn-add-beneficiary').addEventListener('click', () => ModalManager.openModal('modal-beneficiary'));
    document.getElementById('btn-new-account').addEventListener('click', () => ModalManager.openModal('modal-account'));

    document.getElementById('form-beneficiary').addEventListener('submit', handleAddBeneficiary);
    document.getElementById('form-account').addEventListener('submit', handleCreateAccount);

    // Filtrer le compte destinataire quand on change le compte source
    document.getElementById('compte-source').addEventListener('change', (e) => {
        document.getElementById('compte-destinataire').value = '';
        buildDestinationDropdown(e.target.value);
    });

    // Sanitisation en temps réel du champ IBAN (empêche les caractères invalides)
    document.getElementById('bene-iban').addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        e.target.value = FormValidator.sanitizeIBAN(e.target.value);
        e.target.setSelectionRange(pos, pos);
    });

    // Sanitisation en temps réel du champ BIC
    document.getElementById('bene-bic').addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        e.target.value = FormValidator.sanitizeBIC(e.target.value);
        e.target.setSelectionRange(pos, pos);
    });
}

function buildDestinationDropdown(excludeAccountId = null) {
    const destSelect    = document.getElementById('compte-destinataire');
    const accounts      = window.dashboardAccounts || [];
    const beneficiaries = window.dashboardBeneficiaries || [];

    destSelect.innerHTML = '<option value="" disabled selected>Choisir un destinataire</option>';

    // Mes comptes (hors compte source)
    const internalAccounts = accounts.filter(a => String(a.id) !== String(excludeAccountId));
    if (internalAccounts.length > 0) {
        const group = document.createElement('optgroup');
        group.label = '🏦 Mes comptes';
        internalAccounts.forEach(account => {
            const option = document.createElement('option');
            option.value = `account:${account.id}`;
            option.textContent = `${account.type_compte} (${Formatter.formatCurrency(account.solde)})`;
            group.appendChild(option);
        });
        destSelect.appendChild(group);
    }

    // Bénéficiaires externes uniquement
    const external = beneficiaries.filter(b => b.relation !== 'Compte interne');
    if (external.length > 0) {
        const group = document.createElement('optgroup');
        group.label = '👤 Bénéficiaires';
        external.forEach(b => {
            const option = document.createElement('option');
            option.value = `beneficiary:${b.id}`;
            option.textContent = `${b.name} — ${Formatter.maskIBAN(b.iban)}`;
            group.appendChild(option);
        });
        destSelect.appendChild(group);
    }
}

// ===========================
// TRANSACTIONS
// ===========================

async function loadTransactions() {
    const list   = document.getElementById('transactions-list');
    const userId = localStorage.getItem('user_id');

    try {
        list.innerHTML = '<p class="loading">⏳ Chargement...</p>';

        const response  = await APIClient.get(`/api/transfers/by-user/${userId}`);
        const transfers = response.transfers || [];

        renderTransactionsGlobal(list, transfers);

    } catch (error) {
        list.innerHTML = '<p class="text-muted">⚠️ Erreur lors du chargement</p>';
    }
}

function renderTransactionsGlobal(container, transfers) {
    container.innerHTML = '';

    const title = document.getElementById('transactions-title');
    if (title) title.textContent = '📈 Transactions récentes';

    if (transfers.length === 0) {
        container.innerHTML = '<p class="text-muted">📭 Aucune transaction pour le moment.</p>';
        return;
    }

    const table = document.createElement('table');
    table.className = 'transactions-table';
    table.innerHTML = `
        <thead>
            <tr>
                <th>📅 Date</th>
                <th>🏷️ Type</th>
                <th>👤 Bénéficiaire</th>
                <th>📝 Motif</th>
                <th>💶 Montant</th>
            </tr>
        </thead>
        <tbody>
            ${transfers.map(t => {
                const received   = t.direction === 'received';
                const isInterest = t.type === 'Intérêt automatique';
                const amtClass   = received ? 'tx-received' : 'tx-sent';
                const amtText    = received
                    ? `+${Formatter.formatCurrency(t.amount)}`
                    : `-${Formatter.formatCurrency(t.amount)}`;
                const label      = isInterest ? 'Intérêts bancaires'
                                 : received    ? `De : ${t.src_name || '—'}`
                                 :               t.dest_name || '—';
                const motif = t.raison ? t.raison : '<em style="color:#94a3b8">Aucun motif</em>';
                return `
                    <tr>
                        <td>${Formatter.formatDate(t.date_transfer)}</td>
                        <td>${t.type}</td>
                        <td>${label}</td>
                        <td>${motif}</td>
                        <td class="${amtClass}">${amtText}</td>
                    </tr>
                `;
            }).join('')}
        </tbody>
    `;
    container.appendChild(table);
}

async function loadAccountTransactions(accountId) {
    const list = document.getElementById('transactions-list');
    const title = document.getElementById('transactions-title');

    try {
        list.innerHTML = '<p class="loading">⏳ Chargement...</p>';

        const response  = await APIClient.get(`/api/transfers/by-account/${accountId}`);
        const transfers = response.transfers || [];

        const account = (window.dashboardAccounts || []).find(a => a.id == accountId);
        if (title && account) title.textContent = `📈 Transactions — ${account.type_compte}`;

        list.innerHTML = '';

        if (transfers.length === 0) {
            list.innerHTML = '<p class="text-muted">📭 Aucune transaction pour ce compte.</p>';
            return;
        }

        const table = document.createElement('table');
        table.className = 'transactions-table';
        table.innerHTML = `
            <thead>
                <tr>
                    <th>📅 Date</th>
                    <th>🏷️ Type</th>
                    <th>↔️ Sens</th>
                    <th>📝 Motif</th>
                    <th>💶 Montant</th>
                </tr>
            </thead>
            <tbody>
                ${transfers.map(t => {
                    const sent     = t.direction === 'sent';
                    const isInterest = t.type === 'Intérêt automatique';
                    const label    = isInterest ? 'Intérêts bancaires' : sent ? t.dest_name || '—' : `De : ${t.src_name}`;
                    const amtClass = sent ? 'tx-sent' : 'tx-received';
                    const amtText  = sent ? `-${Formatter.formatCurrency(t.amount)}` : `+${Formatter.formatCurrency(t.amount)}`;
                    const motif    = t.raison ? t.raison : '<em style="color:#94a3b8">Aucun motif</em>';
                    return `
                        <tr>
                            <td>${Formatter.formatDate(t.date_transfer)}</td>
                            <td>${t.type}</td>
                            <td>${label}</td>
                            <td>${motif}</td>
                            <td class="${amtClass}">${amtText}</td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        `;
        list.appendChild(table);

    } catch (error) {
        list.innerHTML = '<p class="text-muted">⚠️ Erreur lors du chargement</p>';
    }
}

// ===========================
// DÉCONNEXION
// ===========================

function handleLogout() {
    if (confirm('Êtes-vous sûr de vouloir vous déconnecter ?')) {
        localStorage.removeItem('bank_token');
        localStorage.removeItem('username');
        localStorage.removeItem('user_id');

        NotificationManager.showSuccess('👋 Déconnexion en cours...');
        setTimeout(() => { window.location.href = '/'; }, 1000);
    }
}
