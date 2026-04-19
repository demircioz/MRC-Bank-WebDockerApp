// scripts/utils/ui.js — Notifications, Modales, Formatage

class NotificationManager {
    static showSuccess(message, duration = NOTIFICATION_DURATION) { this.show(message, 'success', duration); }
    static showError(message, duration = NOTIFICATION_DURATION)   { this.show(message, 'error', duration); }
    static showInfo(message, duration = NOTIFICATION_DURATION)    { this.show(message, 'info', duration); }

    static show(message, type = 'info', duration = NOTIFICATION_DURATION) {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `<span>${message}</span>`;
        document.body.appendChild(notification);

        setTimeout(() => { notification.style.opacity = '1'; }, 10);
        setTimeout(() => {
            notification.classList.add('removing');
            setTimeout(() => notification.remove(), 300);
        }, duration);
    }
}

class ModalManager {
    static openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) { modal.classList.add('active'); document.body.style.overflow = 'hidden'; }
    }

    static closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) { modal.classList.remove('active'); document.body.style.overflow = 'auto'; }
    }

    static setupCloseButtons() {
        document.querySelectorAll('[data-close]').forEach(button => {
            button.addEventListener('click', (e) => {
                this.closeModal(e.target.closest('[data-close]').dataset.close);
            });
        });

        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeModal(modal.id);
            });
        });
    }
}

class Formatter {
    static formatCurrency(amount) {
        return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(amount);
    }

    static formatDate(date) {
        // PostgreSQL retourne en UTC sans 'Z', on force l'interprétation UTC 
        const d = (typeof date === 'string' && !date.endsWith('Z') && !date.includes('+'))
            ? new Date(date + 'Z')
            : new Date(date);
        return new Intl.DateTimeFormat('fr-FR', {
            year: 'numeric', month: 'long', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }).format(d);
    }

    static formatIBAN(iban) { return iban.replace(/(.{4})/g, '$1 ').trim(); }

    static maskIBAN(iban) {
        if (!iban || iban.length < 12) return iban;
        return iban.substring(0, 4) + ' ' + '*'.repeat(iban.length - 8) + ' ' + iban.substring(iban.length - 4);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    ModalManager.setupCloseButtons();
});
