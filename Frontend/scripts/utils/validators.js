// scripts/utils/validators.js — Validation des formulaires

class FormValidator {
    static validateEmail(email)       { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
    static validateIBAN(iban) {
        const cleaned = iban.replace(/\s/g, '').toUpperCase();
        // Format : 2 lettres pays + 2 chiffres de contrôle + 11-30 alphanumériques
        if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(cleaned)) return false;
        // Algorithme MOD-97
        const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
        const numeric = rearranged.split('').map(c =>
            isNaN(c) ? (c.charCodeAt(0) - 55).toString() : c
        ).join('');
        let remainder = 0;
        for (const chunk of numeric.match(/.{1,9}/g) || []) {
            remainder = parseInt(remainder.toString() + chunk) % 97;
        }
        return remainder === 1;
    }

    static sanitizeBIC(value) {
        // BIC : lettres et chiffres uniquement, majuscules, 11 caractères max
        return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 11);
    }

    static sanitizeIBAN(value) {
        const raw = value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 34);
        let result = '';
        for (let i = 0; i < raw.length; i++) {
            if (i < 2) {
                if (/[A-Z]/.test(raw[i])) result += raw[i]; // positions 0-1 : lettres (pays)
            } else {
                if (/[0-9]/.test(raw[i])) result += raw[i]; // positions 2+ : chiffres uniquement
            }
        }
        return result;
    }
    static validatePassword(password) { return password.length >= 8; }
    static validateUsername(username) { return username.length >= 3 && username.length <= 20 && /^[a-zA-Z0-9_-]+$/.test(username); }

    static showFieldError(fieldId, message) {
        const field = document.getElementById(fieldId);
        const errorEl = document.getElementById(`${fieldId}-error`);
        if (field)   field.style.borderColor = '#ef4444';
        if (errorEl) { errorEl.textContent = message; errorEl.classList.remove('hidden'); }
    }

    static clearFieldError(fieldId) {
        const field = document.getElementById(fieldId);
        const errorEl = document.getElementById(`${fieldId}-error`);
        if (field)   field.style.borderColor = '';
        if (errorEl) { errorEl.textContent = ''; errorEl.classList.add('hidden'); }
    }
}
