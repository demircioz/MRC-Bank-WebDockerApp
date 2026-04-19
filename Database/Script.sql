BEGIN;

DROP TABLE IF EXISTS transfers CASCADE;
DROP TABLE IF EXISTS beneficiaries CASCADE;
DROP TABLE IF EXISTS bank_accounts CASCADE;
DROP TABLE IF EXISTS users_bank CASCADE;

-- Table des utilisateurs
CREATE TABLE users_bank (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    firstname VARCHAR(100) NOT NULL,
    name VARCHAR(100) NOT NULL,
    civilite VARCHAR(10),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Table des comptes bancaires
CREATE TABLE bank_accounts (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users_bank(id) ON DELETE CASCADE,
    type_compte VARCHAR(50) NOT NULL,
    iban VARCHAR(34) NOT NULL UNIQUE,
    solde DECIMAL(10,2) NOT NULL DEFAULT 0,
    description VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Table des bénéficiaires
CREATE TABLE beneficiaries (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users_bank(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    iban VARCHAR(34) NOT NULL,
    bic VARCHAR(20),
    relation VARCHAR(50),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, iban)
);

-- Table des virements
CREATE TABLE transfers (
    id SERIAL PRIMARY KEY,
    account_source_id INT NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
    beneficiary_id INT REFERENCES beneficiaries(id) ON DELETE RESTRICT,
    to_account_id INT REFERENCES bank_accounts(id) ON DELETE RESTRICT,
    amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    type VARCHAR(50) NOT NULL DEFAULT 'Virement',
    raison VARCHAR(255),
    date_transfer TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes pour les performances
CREATE INDEX idx_accounts_user ON bank_accounts(user_id);
CREATE INDEX idx_accounts_created ON bank_accounts(created_at);
CREATE INDEX idx_beneficiaries_user ON beneficiaries(user_id);
CREATE INDEX idx_beneficiaries_created ON beneficiaries(created_at);
CREATE INDEX idx_transfers_source ON transfers(account_source_id);
CREATE INDEX idx_transfers_date ON transfers(date_transfer);

COMMIT;