"""Point d'entrée de l'API MRC Banque"""

from fastapi import FastAPI, HTTPException
from database import get_db_connection
from routers import auth, accounts, transfers, beneficiaries
from interest_worker import InterestWorker

app = FastAPI(title="API MRC Banque")

# Enregistrement des routers
app.include_router(auth.router)
app.include_router(accounts.router)
app.include_router(transfers.router)
app.include_router(beneficiaries.router)


@app.get("/")
def read_root():
    return {"message": "Bienvenue sur l'API MRC Banque"}


# --- Route utilitaire (dev uniquement) ---
@app.post("/cheat/add-money/{account_id}")
def cheat_add_money(account_id: int, amount: float):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur DB")
    cur = conn.cursor()
    cur.execute("UPDATE bank_accounts SET solde = solde + %s WHERE id = %s", (amount, account_id))
    conn.commit()
    cur.close()
    conn.close()
    return {"message": f"{amount}€ ajoutés magiquement au compte {account_id} !"}

@app.post("/cheat/simulate-interest")
def cheat_simulate_interest():
    """Déclenche manuellement un cycle d'intérêts (dev uniquement)"""
    worker = InterestWorker()
    worker.connect_db()
    updated = worker.apply_interest()
    worker.disconnect_db()
    return {"message": f"Intérêts appliqués sur {updated} compte(s) éligible(s).", "accounts_updated": updated}


@app.get("/cheat/accounts")
def cheat_get_all_accounts():
    """Route utilitaire pour lister tous les comptes dans la console de triche"""
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur DB")
    
    cur = conn.cursor()
    cur.execute("""
        SELECT a.id, a.type_compte, a.solde, u.firstname, u.name, u.username
        FROM bank_accounts a
        JOIN users_bank u ON a.user_id = u.id
        ORDER BY u.name, u.firstname
    """)
    rows = cur.fetchall()
    cur.close()
    conn.close()
    
    return {"accounts": [
        {
            "account_id": r[0],
            "type": r[1],
            "solde": float(r[2]),
            "user_firstname": r[3],
            "user_name": r[4],
            "username": r[5]
        } for r in rows
    ]}