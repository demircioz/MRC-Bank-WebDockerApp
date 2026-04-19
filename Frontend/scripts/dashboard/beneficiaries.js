// scripts/dashboard/beneficiaries.js — Gestion des bénéficiaires

window.dashboardBeneficiaries = [];

async function loadBeneficiaries() {
    const list   = document.getElementById('beneficiaires-list');
    const userId = localStorage.getItem('user_id');

    try {
        list.innerHTML = '<li><p class="loading">⏳ Chargement...</p></li>';

        const response      = await APIClient.get(`/api/beneficiaries/${userId}`);
        const beneficiaries = response.beneficiaries || [];

        window.dashboardBeneficiaries = beneficiaries;
        list.innerHTML = '';

        // Afficher uniquement les bénéficiaires externes (les comptes internes sont gérés via les comptes)
        const external = beneficiaries.filter(b => b.relation !== 'Compte interne');

        if (external.length === 0) {
            list.innerHTML = '<li><p class="text-muted">👥 Aucun bénéficiaire enregistré.</p></li>';
        } else {
            external.forEach(b => list.appendChild(createBeneficiaryElement(b)));
        }

        buildDestinationDropdown();

    } catch (error) {
        list.innerHTML = '<li><p class="text-muted">⚠️ Erreur lors du chargement</p></li>';
        NotificationManager.showError(error.message);
    }
}

function createBeneficiaryElement(beneficiary) {
    const item = document.createElement('li');
    item.className = 'beneficiary-item';
    item.innerHTML = `
        <div class="beneficiary-info">
            <div class="beneficiary-name">👤 ${beneficiary.name}</div>
            <div class="beneficiary-account">${Formatter.maskIBAN(beneficiary.iban)}</div>
        </div>
        <button class="btn-delete" onclick="deleteBeneficiary(${beneficiary.id})" title="Supprimer">🗑️</button>
    `;
    return item;
}

async function handleAddBeneficiary(e) {
    e.preventDefault();

    const name     = document.getElementById('bene-name').value.trim();
    const iban     = document.getElementById('bene-iban').value.trim().toUpperCase();
    const bic      = document.getElementById('bene-bic').value.trim();
    const relation = document.getElementById('bene-relation').value;
    const userId   = parseInt(localStorage.getItem('user_id'));

    if (!name || !iban) {
        NotificationManager.showError('⚠️ Veuillez remplir les champs obligatoires');
        return;
    }

    if (!FormValidator.validateIBAN(iban)) {
        NotificationManager.showError('❌ IBAN invalide');
        return;
    }

    try {
        await APIClient.post('/api/beneficiaries', {
            user_id: userId, name, iban, bic: bic || null, relation
        });

        NotificationManager.showSuccess('✅ Bénéficiaire ajouté avec succès !');
        ModalManager.closeModal('modal-beneficiary');
        document.getElementById('form-beneficiary').reset();
        loadBeneficiaries();

    } catch (error) {
        NotificationManager.showError(error.message);
    }
}

async function deleteBeneficiary(beneficiaryId) {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce bénéficiaire ?')) return;

    try {
        await APIClient.delete(`/api/beneficiaries/${beneficiaryId}`);
        NotificationManager.showSuccess('🗑️ Bénéficiaire supprimé');
        loadBeneficiaries();
    } catch (error) {
        NotificationManager.showError(error.message);
    }
}
