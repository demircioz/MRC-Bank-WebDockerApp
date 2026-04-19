"""Routes de gestion des virements"""

from fastapi import APIRouter, HTTPException, Depends

from database import get_db_connection
from models import TransferCreate
from auth_utils import get_current_user

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.post("")
def create_transfer(transfer: TransferCreate, current_user: int = Depends(get_current_user)):
    if transfer.amount <= 0:
        raise HTTPException(status_code=400, detail="Le montant doit être supérieur à zéro.")

    if not transfer.beneficiary_id and not transfer.to_account_id:
        raise HTTPException(status_code=400, detail="Veuillez spécifier un bénéficiaire ou un compte de destination.")

    if transfer.beneficiary_id and transfer.to_account_id:
        raise HTTPException(status_code=400, detail="Impossible d'envoyer vers un bénéficiaire ET un compte en même temps.")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()

        # 1. Vérifier que le compte source appartient à l'utilisateur connecté
        # SELECT FOR UPDATE verrouille la ligne pour éviter la race condition
        cur.execute("SELECT user_id, solde FROM bank_accounts WHERE id = %s FOR UPDATE", (transfer.account_source_id,))
        account = cur.fetchone()
        if not account:
            raise HTTPException(status_code=404, detail="Compte source introuvable.")
        if account[0] != current_user:
            raise HTTPException(status_code=403, detail="Accès non autorisé")
        if account[1] < transfer.amount:
            raise HTTPException(status_code=400, detail="Solde insuffisant sur le compte source.")

        # 2. Débiter le compte source
        cur.execute(
            "UPDATE bank_accounts SET solde = solde - %s WHERE id = %s",
            (transfer.amount, transfer.account_source_id),
        )

        # 3. Créditer le compte destinataire
        transfer_type = "Virement"
        recorded_to_account_id = transfer.to_account_id

        if transfer.to_account_id:
            cur.execute("SELECT id FROM bank_accounts WHERE id = %s", (transfer.to_account_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Compte de destination introuvable.")
            cur.execute(
                "UPDATE bank_accounts SET solde = solde + %s WHERE id = %s",
                (transfer.amount, transfer.to_account_id),
            )
            transfer_type = "Virement interne"
        elif transfer.beneficiary_id:
            # Vérifier si le bénéficiaire correspond à un compte interne (même banque)
            cur.execute(
                """
                SELECT ba.id FROM bank_accounts ba
                JOIN beneficiaries b ON b.iban = ba.iban
                WHERE b.id = %s AND ba.id != %s
                """,
                (transfer.beneficiary_id, transfer.account_source_id),
            )
            internal = cur.fetchone()
            if internal:
                cur.execute(
                    "UPDATE bank_accounts SET solde = solde + %s WHERE id = %s",
                    (transfer.amount, internal[0]),
                )
                recorded_to_account_id = internal[0]  # stocker pour que le compte destinataire voie la transaction
                transfer_type = "Virement interne"

        # 4. Enregistrer le virement
        cur.execute(
            """
            INSERT INTO transfers (account_source_id, beneficiary_id, to_account_id, amount, type, raison)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (transfer.account_source_id, transfer.beneficiary_id, recorded_to_account_id, transfer.amount, transfer_type, transfer.raison),
        )
        transfer_id = cur.fetchone()[0]

        conn.commit()
        cur.close()
        conn.close()

        return {"message": "Virement effectué avec succès", "transfer_id": transfer_id}

    except Exception as e:
        conn.rollback()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Une erreur est survenue lors du virement.")


@router.get("/by-user/{user_id}")
def get_transfers_by_user(user_id: int, current_user: int = Depends(get_current_user)):
    if user_id != current_user:
        raise HTTPException(status_code=403, detail="Accès non autorisé")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT t.id, t.amount, t.type, t.raison, t.date_transfer,
                   COALESCE(b.name, ba_dest.type_compte) AS dest_name,
                   ba_src.type_compte AS src_name,
                   CASE
                       WHEN t.type = 'Intérêt automatique' THEN 'received'
                       WHEN a_src.user_id = %s THEN 'sent'
                       ELSE 'received'
                   END AS direction
            FROM transfers t
            LEFT JOIN beneficiaries b ON t.beneficiary_id = b.id
            LEFT JOIN bank_accounts ba_dest ON t.to_account_id = ba_dest.id
            LEFT JOIN bank_accounts ba_src ON t.account_source_id = ba_src.id
            LEFT JOIN bank_accounts a_src ON t.account_source_id = a_src.id
            WHERE a_src.user_id = %s
               OR t.to_account_id IN (SELECT id FROM bank_accounts WHERE user_id = %s)
            ORDER BY t.date_transfer DESC
            LIMIT 20
            """,
            (user_id, user_id, user_id),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()

        return {"transfers": [
            {
                "id": r[0],
                "amount": float(r[1]),
                "type": r[2],
                "raison": r[3],
                "date_transfer": r[4].isoformat() if r[4] else None,
                "dest_name": r[5],
                "src_name": r[6],
                "direction": r[7],
            }
            for r in rows
        ]}

    except Exception:
        raise HTTPException(status_code=500, detail="Erreur lors de la récupération des transactions.")


@router.get("/by-account/{account_id}")
def get_transfers_by_account(account_id: int, current_user: int = Depends(get_current_user)):
    """Retourne toutes les transactions d'un compte (envoyées + reçues)."""
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()

        # Vérifier que le compte appartient à l'utilisateur
        cur.execute("SELECT user_id FROM bank_accounts WHERE id = %s", (account_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Compte introuvable.")
        if row[0] != current_user:
            raise HTTPException(status_code=403, detail="Accès non autorisé")

        cur.execute(
            """
            SELECT t.id, t.amount, t.type, t.raison, t.date_transfer,
                   COALESCE(b.name, ba_dest.type_compte) AS dest_name,
                   ba_src.type_compte AS src_name,
                   CASE
                       WHEN t.type = 'Intérêt automatique' THEN 'received'
                       WHEN t.account_source_id = %s THEN 'sent'
                       ELSE 'received'
                   END AS direction
            FROM transfers t
            LEFT JOIN beneficiaries b ON t.beneficiary_id = b.id
            LEFT JOIN bank_accounts ba_dest ON t.to_account_id = ba_dest.id
            JOIN bank_accounts ba_src ON t.account_source_id = ba_src.id
            WHERE t.account_source_id = %s OR t.to_account_id = %s
            ORDER BY t.date_transfer DESC
            LIMIT 50
            """,
            (account_id, account_id, account_id),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()

        return {"transfers": [
            {
                "id": r[0],
                "amount": float(r[1]),
                "type": r[2],
                "raison": r[3],
                "date_transfer": r[4].isoformat() if r[4] else None,
                "dest_name": r[5],
                "src_name": r[6],
                "direction": r[7],
            }
            for r in rows
        ]}

    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Erreur lors de la récupération des transactions.")


@router.get("/{account_id}")
def get_transfers(account_id: int, current_user: int = Depends(get_current_user)):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()

        # Vérifier que le compte appartient à l'utilisateur connecté
        cur.execute("SELECT user_id FROM bank_accounts WHERE id = %s", (account_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Compte introuvable.")
        if row[0] != current_user:
            raise HTTPException(status_code=403, detail="Accès non autorisé")

        cur.execute(
            """
            SELECT t.id, t.amount, t.type, t.raison, t.date_transfer, b.name AS beneficiary_name
            FROM transfers t
            LEFT JOIN beneficiaries b ON t.beneficiary_id = b.id
            WHERE t.account_source_id = %s
            ORDER BY t.date_transfer DESC
            """,
            (account_id,),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()

        return {"transfers": [
            {
                "id": r[0],
                "amount": float(r[1]),
                "type": r[2],
                "raison": r[3],
                "date_transfer": r[4].isoformat() if r[4] else None,
                "beneficiary_name": r[5],
            }
            for r in rows
        ]}

    except Exception:
        raise HTTPException(status_code=500, detail="Erreur lors de la récupération des transactions.")
