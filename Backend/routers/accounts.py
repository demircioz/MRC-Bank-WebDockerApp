"""Routes de gestion des comptes bancaires"""

import random
from fastapi import APIRouter, HTTPException, Depends

from database import get_db_connection
from models import AccountCreate
from auth_utils import get_current_user

router = APIRouter(prefix="/accounts", tags=["accounts"])


def generate_iban() -> str:
    """Génère un IBAN français valide (27 caractères) avec chiffres de contrôle MOD-97."""
    bban = "".join(random.choices("0123456789", k=23))
    # Réorganisation : BBAN + "FR00" → conversion lettres → numérique → 98 - (mod 97)
    rearranged = bban + "FR00"
    numeric = "".join(str(ord(c) - 55) if c.isalpha() else c for c in rearranged)
    check = 98 - (int(numeric) % 97)
    return f"FR{check:02d}{bban}"


@router.post("")
def create_account(account: AccountCreate, current_user: int = Depends(get_current_user)):
    if account.user_id != current_user:
        raise HTTPException(status_code=403, detail="Accès non autorisé")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    iban = generate_iban()

    try:
        cur = conn.cursor()

        cur.execute("SELECT id FROM users_bank WHERE id = %s", (account.user_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Utilisateur introuvable")

        # Vérifier les comptes à exemplaire unique
        if account.account_type in ("Compte Courant", "Livret A", "Assurance Vie"):
            cur.execute(
                "SELECT id FROM bank_accounts WHERE user_id = %s AND type_compte = %s",
                (account.user_id, account.account_type),
            )
            if cur.fetchone():
                raise HTTPException(
                    status_code=400,
                    detail=f"Vous possédez déjà un(e) {account.account_type}. Un seul est autorisé par client."
                )

        cur.execute(
            """
            INSERT INTO bank_accounts (user_id, type_compte, iban, solde, description)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, iban
            """,
            (account.user_id, account.account_type, iban, 0.0, account.description),
        )
        new_account = cur.fetchone()

        # Récupérer le nom de l'utilisateur pour nommer le bénéficiaire
        cur.execute("SELECT firstname, name FROM users_bank WHERE id = %s", (account.user_id,))
        user = cur.fetchone()
        full_name = f"{user[0] or ''} {user[1] or ''}".strip() if user else "Mon compte"
        beneficiary_name = f"{account.account_type} — {full_name}"

        # Enregistrer automatiquement ce compte comme bénéficiaire interne
        cur.execute(
            """
            INSERT INTO beneficiaries (user_id, name, iban, bic, relation)
            SELECT %s, %s, %s, NULL, 'Compte interne'
            WHERE NOT EXISTS (
                SELECT 1 FROM beneficiaries WHERE user_id = %s AND iban = %s
            )
            """,
            (account.user_id, beneficiary_name, iban, account.user_id, iban),
        )

        conn.commit()
        cur.close()
        conn.close()

        return {
            "message": f"Compte {account.account_type} créé avec succès",
            "account_id": new_account[0],
            "iban": new_account[1],
        }

    except Exception as e:
        conn.rollback()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")


@router.get("/{user_id}")
def get_accounts(user_id: int, current_user: int = Depends(get_current_user)):
    if user_id != current_user:
        raise HTTPException(status_code=403, detail="Accès non autorisé")
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT id, type_compte, iban, solde, description, created_at
            FROM bank_accounts
            WHERE user_id = %s
            ORDER BY created_at ASC
            """,
            (user_id,),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()

        accounts = [
            {
                "id": r[0],
                "type_compte": r[1],
                "iban": r[2],
                "solde": float(r[3]),
                "description": r[4],
                "created_at": r[5].isoformat() if r[5] else None,
            }
            for r in rows
        ]
        return {"accounts": accounts}

    except Exception:
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")
