# Étape 1 : Build
FROM python:3.11.9-slim AS builder
WORKDIR /app
COPY requirements.txt .
RUN pip install --user --no-cache-dir -r requirements.txt

# Étape 2 : Runtime (Image finale plus légère et sûre)
FROM python:3.11.9-slim
WORKDIR /app

# Création d'un utilisateur non-root pour la sécurité
RUN adduser --disabled-password --gecos "" appuser
USER appuser

# Copie des dépendances depuis l'étape builder
COPY --from=builder /root/.local /home/appuser/.local
COPY . .

# Mise à jour du PATH pour trouver les dépendances installées
ENV PATH=/home/appuser/.local/bin:$PATH

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]