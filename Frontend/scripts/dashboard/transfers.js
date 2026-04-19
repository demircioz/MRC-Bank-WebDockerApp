// scripts/dashboard/transfers.js — Gestion des virements

async function handleTransferSubmit(e) {
    e.preventDefault();

    const sourceId   = document.getElementById('compte-source').value;
    const destValue  = document.getElementById('compte-destinataire').value;
    const amount     = parseFloat(document.getElementById('montant-virement').value);
    const reason     = document.getElementById('motif-virement').value.trim();

    if (!sourceId || !destValue || !amount || amount <= 0) {
        NotificationManager.showError('⚠️ Veuillez remplir tous les champs obligatoires');
        return;
    }

    const [destType, destId] = destValue.split(':');

    const sourceSelect = document.getElementById('compte-source');
    const destSelect   = document.getElementById('compte-destinataire');

    document.getElementById('confirm-from').textContent   = sourceSelect.options[sourceSelect.selectedIndex].text;
    document.getElementById('confirm-to').textContent     = destSelect.options[destSelect.selectedIndex].text;
    document.getElementById('confirm-amount').textContent = Formatter.formatCurrency(amount);
    document.getElementById('confirm-reason').textContent = reason || 'Non spécifié';

    ModalManager.openModal('modal-transfer');

    const confirmBtn = document.getElementById('confirm-transfer-btn');
    confirmBtn.onclick = () => confirmTransfer(sourceId, destType, destId, amount, reason);
}

async function confirmTransfer(sourceId, destType, destId, amount, reason) {
    const confirmBtn = document.getElementById('confirm-transfer-btn');
    confirmBtn.disabled    = true;
    confirmBtn.textContent = '⏳ Traitement...';

    const body = {
        account_source_id: parseInt(sourceId),
        amount,
        raison: reason || null
    };

    if (destType === 'account') {
        body.to_account_id = parseInt(destId);
    } else {
        body.beneficiary_id = parseInt(destId);
    }

    try {
        await APIClient.post('/api/transfers', body);

        NotificationManager.showSuccess('✅ Virement effectué avec succès !');
        ModalManager.closeModal('modal-transfer');
        document.getElementById('transfer-form').reset();
        loadAccounts();
        loadTransactions();

    } catch (error) {
        NotificationManager.showError(error.message);
    } finally {
        confirmBtn.disabled    = false;
        confirmBtn.textContent = '✅ Confirmer';
    }
}
