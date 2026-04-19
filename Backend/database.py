"""Connexion à la base de données PostgreSQL"""

import psycopg2
import os


def get_db_connection():
    """Retourne une connexion psycopg2 ou None en cas d'échec."""
    try:
        conn = psycopg2.connect(
            host=os.getenv("DB_HOST", "db"),
            database=os.getenv("DB_NAME", "bank_db"),
            user=os.getenv("DB_USER", "bank_user"),
            password=os.getenv("DB_PASSWORD", "bank_pass"),
        )
        return conn
    except Exception as e:
        print(f"Erreur de connexion à la DB: {e}")
        return None
