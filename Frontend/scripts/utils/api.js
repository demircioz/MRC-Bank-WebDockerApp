// scripts/utils/api.js — Client HTTP + authentification

const API_BASE = '';
const NOTIFICATION_DURATION = 3500;

class APIClient {
    static async request(method, endpoint, data = null) {
        const options = {
            method,
            headers: { 'Content-Type': 'application/json' }
        };

        const token = localStorage.getItem('bank_token');
        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        if (data && (method === 'POST' || method === 'PUT')) {
            options.body = JSON.stringify(data);
        }

        try {
            const response = await fetch(`${API_BASE}${endpoint}`, options);
            const result = await response.json();

            if (!response.ok) {
                throw {
                    status: response.status,
                    message: result.detail || result.message || 'Une erreur est survenue',
                    data: result
                };
            }

            return result;
        } catch (error) {
            if (error.status) throw error;
            throw { status: 0, message: 'Erreur de connexion au serveur', originalError: error };
        }
    }

    static get(endpoint)           { return this.request('GET', endpoint); }
    static post(endpoint, data)    { return this.request('POST', endpoint, data); }
    static put(endpoint, data)     { return this.request('PUT', endpoint, data); }
    static delete(endpoint)        { return this.request('DELETE', endpoint); }
}

function checkAuth() {
    const token = localStorage.getItem('bank_token');

    if (!token || token === 'connected') {
        localStorage.removeItem('bank_token');
        window.location.href = '/login.html';
        return false;
    }

    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.exp * 1000 < Date.now()) {
            localStorage.removeItem('bank_token');
            window.location.href = '/login.html';
            return false;
        }
    } catch (e) {
        localStorage.removeItem('bank_token');
        window.location.href = '/login.html';
        return false;
    }

    return true;
}
