"""Utilitaires JWT : création et vérification des tokens"""

import os
import jwt
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, Header

SECRET_KEY = os.getenv("JWT_SECRET", "mrc_banque_secret_key_change_me")
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24


def create_token(user_id: int) -> str:
    """Génère un JWT signé contenant l'id utilisateur, valable 24h."""
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_EXPIRE_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(authorization: Optional[str] = Header(None)) -> int:
    """
    Dépendance FastAPI : lit le header Authorization, vérifie le JWT
    et retourne l'user_id. Lève une 401 si le token est absent/invalide/expiré.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token manquant ou invalide")

    token = authorization.split(" ", 1)[1]

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expiré, veuillez vous reconnecter")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token invalide")
