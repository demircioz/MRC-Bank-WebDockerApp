# On part d'une image Nginx légère
FROM nginx:1.27-alpine

# On supprime la configuration par défaut de Nginx et on met la nôtre
COPY nginx.conf /etc/nginx/conf.d/default.conf

# On copie tous vos fichiers (html, css, js, etc.) dans le dossier web de Nginx
COPY . /usr/share/nginx/html

# On expose le port 80
EXPOSE 80