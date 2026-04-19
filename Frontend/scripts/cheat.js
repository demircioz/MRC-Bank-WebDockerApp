// scripts/cheat.js — Console de triche MRC Banque

document.addEventListener('DOMContentLoaded', () => {
    loadCheatAccounts();
});

async function loadCheatAccounts() {
    const select = document.getElementById('account-id');
    try {
        // L'appel passe par /api/ pour que Nginx le redirige au Backend
        const response = await fetch('/api/cheat/accounts');
        if (!response.ok) throw new Error("Erreur serveur");
        
        const data = await response.json();
        
        select.innerHTML = '<option value="" disabled selected>— Choisissez un compte —</option>';
        
        if (data.accounts.length === 0) {
            select.innerHTML = '<option value="" disabled>Aucun compte existant (créez un utilisateur d\'abord)</option>';
            return;
        }

        data.accounts.forEach(acc => {
            const option = document.createElement('option');
            option.value = acc.account_id;
            option.textContent = `${acc.user_firstname} ${acc.user_name} — ${acc.type} (${acc.solde}€) [ID: ${acc.account_id}]`;
            select.appendChild(option);
        });
        
        addLog('Base de données synchronisée : Liste des comptes chargée.', 'success');
    } catch (error) {
        select.innerHTML = '<option value="" disabled>❌ Erreur de chargement</option>';
        addLog('ERREUR : Impossible de communiquer avec le backend.', 'error');
    }
}

function setAmount(val) {
    document.getElementById('amount').value = val;
    document.getElementById('amount').focus();
}

function addLog(message, type = 'dim') {
    const log = document.getElementById('log');
    const ts = new Date().toLocaleTimeString('fr-FR');
    const line = document.createElement('div');
    line.className = `log-line ${type}`;
    line.textContent = `[${ts}] ${message}`;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
}

function spawnCashParticles(x, y) {
    const emojis = ['💸', '💰', '🤑', '💵', '✨'];
    for (let i = 0; i < 6; i++) {
        const el = document.createElement('div');
        el.className = 'cash-particle';
        el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
        el.style.left = (x + (Math.random() - 0.5) * 120) + 'px';
        el.style.top  = (y + (Math.random() - 0.5) * 60) + 'px';
        el.style.animationDelay = (Math.random() * 0.3) + 's';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1000);
    }
}

async function executeCheat() {
    const accountId  = parseInt(document.getElementById('account-id').value);
    const amount     = parseFloat(document.getElementById('amount').value);
    const btn        = document.getElementById('cheat-btn');
    const resultCard = document.getElementById('result-card');

    resultCard.classList.remove('show');

    if (!accountId || isNaN(accountId) || accountId < 1) {
        addLog('ERREUR : veuillez sélectionner un compte valide.', 'error');
        document.getElementById('account-id').classList.add('shake');
        setTimeout(() => document.getElementById('account-id').classList.remove('shake'), 400);
        return;
    }

    if (!amount || amount <= 0) {
        addLog('ERREUR : montant invalide (doit être > 0).', 'error');
        document.getElementById('amount').classList.add('shake');
        setTimeout(() => document.getElementById('amount').classList.remove('shake'), 400);
        return;
    }

    btn.disabled = true;
    btn.textContent = '⏳ INJECTION EN COURS...';
    addLog(`Injection de ${amount.toLocaleString('fr-FR')}€ → compte #${accountId}...`, 'info');

    try {
        // Préfixé par /api/ pour fonctionner derrière le proxy Docker
        const response = await fetch(`/api/cheat/add-money/${accountId}?amount=${amount}`, {
            method: 'POST'
        });

        const data = await response.json();

        if (response.ok) {
            addLog(`SUCCÈS : ${data.message}`, 'success');
            addLog(`▶ ${amount.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} injectés sur le compte #${accountId}.`, 'success');

            document.getElementById('result-amount').textContent =
                `+${amount.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`;
            document.getElementById('result-meta').textContent =
                `→ Compte #${accountId} | ${new Date().toLocaleString('fr-FR')}`;
            resultCard.classList.add('show');

            const rect = btn.getBoundingClientRect();
            spawnCashParticles(rect.left + rect.width / 2, rect.top);

            // Recharger la liste pour mettre le solde à jour visuellement
            loadCheatAccounts();

        } else {
            addLog(`ÉCHEC (${response.status}) : ${data.detail || 'Erreur inconnue'}`, 'error');
        }

    } catch (err) {
        addLog(`ERREUR RÉSEAU : impossible de contacter le serveur.`, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '▶ EXÉCUTER L\'INJECTION';
    }
}

async function simulateInterest() {
    const btn = document.getElementById('interest-btn');
    btn.disabled = true;
    btn.textContent = '⏳ CALCUL EN COURS...';
    addLog('Déclenchement manuel du cycle d\'intérêts...', 'info');

    try {
        const response = await fetch('/api/cheat/simulate-interest', { method: 'POST' });
        const data = await response.json();

        if (response.ok) {
            addLog(`SUCCÈS : ${data.message}`, 'success');
            loadCheatAccounts();
        } else {
            addLog(`ÉCHEC : ${data.detail || 'Erreur inconnue'}`, 'error');
        }
    } catch (err) {
        addLog('ERREUR RÉSEAU : impossible de contacter le serveur.', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '📈 SIMULER LES INTÉRÊTS';
    }
}

// Touche Entrée pour soumettre
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') executeCheat();
});

// Konami code easter egg
const konami = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
let konamiIdx = 0;
document.addEventListener('keydown', (e) => {
    if (e.key === konami[konamiIdx]) {
        konamiIdx++;
        if (konamiIdx === konami.length) {
            setAmount(999999);
            addLog('🎮 KONAMI CODE ACTIVÉ — JACKPOT CHARGÉ.', 'success');
            konamiIdx = 0;
        }
    } else {
        konamiIdx = 0;
    }
});