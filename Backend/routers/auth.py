"""Routes d'authentification : inscription et connexion"""

from fastapi import APIRouter, HTTPException, Depends
from passlib.context import CryptContext
import psycopg2

from database import get_db_connection
from models import UserRegister, UserLogin
from auth_utils import create_token, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


@router.post("/register")
def register_user(user: UserRegister):
    hashed_password = pwd_context.hash(user.password)

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO users_bank (email, password_hash, firstname, name, username, civilite)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (user.email, hashed_password, user.firstname, user.name, user.username, user.civilite),
        )
        user_id = cur.fetchone()[0]
        conn.commit()
        cur.close()
        conn.close()

        return {"message": "Utilisateur créé avec succès", "user_id": user_id}

    except psycopg2.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=400, detail="Cet email ou nom d'utilisateur est déjà utilisé.")
    except Exception:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")


@router.post("/login")
def login_user(user: UserLogin):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")

    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT id, password_hash, username, firstname, name FROM users_bank WHERE email = %s",
            (user.email,),
        )
        db_user = cur.fetchone()
        cur.close()
        conn.close()

        if not db_user:
            raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

        user_id, hashed_password, username, firstname, name = db_user

        if not pwd_context.verify(user.password, hashed_password):
            raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

        token = create_token(user_id)
        return {
            "message": "Connexion réussie",
            "token": token,
            "user_id": user_id,
            "username": username,
            "firstname": firstname,
            "name": name,
        }

    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Une erreur interne est survenue.")


@router.get("/me")
def get_me(current_user: int = Depends(get_current_user)):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Erreur de connexion à la base de données")
    cur = conn.cursor()
    cur.execute("SELECT id, username, firstname, name FROM users_bank WHERE id = %s", (current_user,))
    row = cur.fetchone()
    cur.close()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    return {"user_id": row[0], "username": row[1], "firstname": row[2], "name": row[3]}
