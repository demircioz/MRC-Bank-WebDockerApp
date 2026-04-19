"""
Worker pour les intérêts sur les comptes d'épargne
Applique automatiquement 3% d'intérêts journaliers sur les Livrets A et Assurance Vie
"""

import psycopg2
import time
import os
import logging
from datetime import datetime, timedelta

# Configuration du logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class InterestWorker:
    def __init__(self):
        self.db_host = os.getenv("DB_HOST", "db")
        self.db_name = os.getenv("DB_NAME", "bank_db")
        self.db_user = os.getenv("DB_USER", "bank_user")
        self.db_password = os.getenv("DB_PASSWORD", "bank_pass")
        self.daily_interest_rate = 0.03  # 3% par jour
        self.check_interval = 3600  # Vérifier toutes les heures
        self.conn = None

    def connect_db(self):
        """Établit la connexion à la base de données"""
        try:
            self.conn = psycopg2.connect(
                host=self.db_host,
                database=self.db_name,
                user=self.db_user,
                password=self.db_password
            )
            logger.info("✓ Connexion à la base de données établie")
            return True
        except Exception as e:
            logger.error(f"✗ Erreur de connexion à la DB: {e}")
            return False

    def disconnect_db(self):
        """Ferme la connexion à la base de données"""
        if self.conn:
            self.conn.close()
            logger.info("Déconnecté de la base de données")

    def apply_interest(self):
        """Applique les intérêts sur les comptes d'épargne"""
        if not self.conn:
            if not self.connect_db():
                return 0

        try:
            cursor = self.conn.cursor()

            # Récupère tous les comptes d'épargne (Livret A et Assurance Vie)
            cursor.execute("""
                SELECT id, solde, type_compte 
                FROM bank_accounts
                WHERE type_compte IN ('Livret A', 'Assurance Vie')
                AND solde > 0
            """)

            savings_accounts = cursor.fetchall()
            
            if not savings_accounts:
                logger.info("Aucun compte d'épargne avec solde positif à traiter")
                cursor.close()
                return 0

            accounts_updated = 0
            total_interest = 0

            # Applique les intérêts
            for account_id, solde, account_type in savings_accounts:
                # Calcul des intérêts : 3% par jour (cast en float car PostgreSQL renvoie Decimal)
                interest = float(solde) * self.daily_interest_rate
                new_balance = float(solde) + interest

                # Mise à jour du solde
                cursor.execute("""
                    UPDATE bank_accounts
                    SET solde = %s
                    WHERE id = %s
                """, (new_balance, account_id))

                # Enregistrement dans l'historique des transactions
                cursor.execute("""
                    INSERT INTO transfers (account_source_id, amount, type, raison, date_transfer)
                    VALUES (%s, %s, 'Intérêt automatique', %s, NOW())
                """, (account_id, interest, f'Intérêts {account_type} 3%'))

                accounts_updated += 1
                total_interest += interest

                logger.debug(f"Compte {account_id} ({account_type}): {solde:.2f}€ → {new_balance:.2f}€ (+{interest:.2f}€)")

            # Commit des changements
            self.conn.commit()
            
            if accounts_updated > 0:
                logger.info(f"✓ {accounts_updated} compte(s) mis à jour. Intérêts totaux: {total_interest:.2f}€")
            
            cursor.close()
            return accounts_updated

        except Exception as e:
            logger.error(f"✗ Erreur lors de l'application des intérêts: {e}")
            try:
                self.conn.rollback()
            except:
                pass
            return 0

    def run(self):
        """Boucle principale du worker"""
        logger.info("=" * 60)
        logger.info("🏦 WORKER INTÉRÊTS DÉMARRÉ")
        logger.info(f"Taux d'intérêt: {self.daily_interest_rate * 100}% par jour")
        logger.info(f"Vérification toutes les {self.check_interval} secondes ({self.check_interval / 3600:.1f}h)")
        logger.info("=" * 60)

        connection_attempts = 0
        max_connection_attempts = 10

        while True:
            try:
                # Reconnexion si nécessaire
                if not self.conn:
                    connection_attempts += 1
                    if connection_attempts > max_connection_attempts:
                        logger.error("Trop de tentatives de connexion échouées. Arrêt.")
                        break
                    
                    logger.info(f"Tentative de connexion {connection_attempts}/{max_connection_attempts}...")
                    if not self.connect_db():
                        time.sleep(5)  # Attendre 5 secondes avant de réessayer
                        continue
                    
                    connection_attempts = 0

                # Appliquer les intérêts
                timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                logger.info(f"[{timestamp}] Vérification des intérêts...")
                
                accounts_updated = self.apply_interest()

                # Attendre avant la prochaine vérification
                logger.info(f"Prochaine vérification dans {self.check_interval}s")
                time.sleep(self.check_interval)

            except KeyboardInterrupt:
                logger.info("Arrêt demandé par l'utilisateur")
                break
            except Exception as e:
                logger.error(f"✗ Erreur dans la boucle principale: {e}")
                self.disconnect_db()
                time.sleep(5)  # Attendre avant de réessayer
            finally:
                pass

        self.disconnect_db()
        logger.info("🏦 WORKER INTÉRÊTS ARRÊTÉ")


def main():
    """Point d'entrée principal"""
    worker = InterestWorker()
    worker.run()


if __name__ == "__main__":
    main()
