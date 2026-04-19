"""Routes de gestion des bénéficiaires"""

import re
from fastapi import APIRouter, HTTPException, Depends
import psycopg2


def validate_iban(iban: str) -> bool:
    """Validation IBAN par algorithme MOD-97."""
    cleaned = re.sub(r'\s', '', iban).upper()
    if not re.match(r'^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$', cleaned):
        return False
    rearranged = cleaned[4:] + cleaned[:4]
    numeric = "".join(str(ord(c) - 55) if c.isalpha() else c for c in rearranged)
    remainder = 0
    for i in range(0, len(numeric), 9):
        remainder = int(str(remainder) + numeric[i:i+9]) % 97
    return remainder == 1

from database import get_db_connection
from models import BeneficiaryCreate
from auth_utils import get_current_user

router = APIRouter(prefix="/beneficiaries", tags=["beneficiaries"])


@router.post("")
def create_beneficiary(beneficiary: BeneficiaryCreate, current_user: int = Depends(get_current_user)):
    if beneficiary.user_id != current_user:
        raise HTTPException(status_code=403, detail="Accès non autorisé")
    if not validate_iban(beneficiary.iban):
        raise HTTPException(status_code=400, detail="IBAN invalide. Veuillez vérifier le format.")
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO beneficiaries (user_id, name, iban, bic, relation)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            """,
            (beneficiary.user_id, beneficiary.name, beneficiary.iban, beneficiary.bic, beneficiary.relation),
        )
        beneficiary_id = cur.fetchone()[0]
        conn.commit()
        cur.close()
        conn.close()

        return {"message": "Bénéficiaire ajouté avec succès", "beneficiary_id": beneficiary_id}

    except psycopg2.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=400, detail="Ce bénéficiaire (IBAN) existe déjà.")
    except Exception:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")


@router.delete("/{beneficiary_id}")
def delete_beneficiary(beneficiary_id: int, current_user: int = Depends(get_current_user)):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute("SELECT user_id FROM beneficiaries WHERE id = %s", (beneficiary_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Bénéficiaire introuvable")
        if row[0] != current_user:
            raise HTTPException(status_code=403, detail="Accès non autorisé")
        cur.execute("UPDATE transfers SET beneficiary_id = NULL WHERE beneficiary_id = %s", (beneficiary_id,))
        cur.execute("DELETE FROM beneficiaries WHERE id = %s RETURNING id", (beneficiary_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Bénéficiaire introuvable")
        conn.commit()
        cur.close()
        conn.close()
        return {"message": "Bénéficiaire supprimé"}
    except Exception as e:
        conn.rollback()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")


@router.get("/{user_id}")
def get_beneficiaries(user_id: int, current_user: int = Depends(get_current_user)):
    if user_id != current_user:
        raise HTTPException(status_code=403, detail="Accès non autorisé")
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT id, name, iban, bic, relation, created_at
            FROM beneficiaries
            WHERE user_id = %s
            ORDER BY name ASC
            """,
            (user_id,),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()

        beneficiaries = [
            {
                "id": r[0],
                "name": r[1],
                "iban": r[2],
                "bic": r[3],
                "relation": r[4],
                "created_at": r[5].isoformat() if r[5] else None,
            }
            for r in rows
        ]
        return {"beneficiaries": beneficiaries}

    except Exception:
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")
