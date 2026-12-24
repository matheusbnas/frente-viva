FROM node:22-alpine
RUN apk add --no-cache su-exec
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY server.js banco.js ./
COPY public ./public
ENV DB=/dados/frente-viva.db HTTPS=1 PROXY=1
EXPOSE 3000
# Ajusta o dono do disco montado e só então roda como usuário comum
CMD ["sh", "-c", "mkdir -p /dados && chown -R node /dados && exec su-exec node node server.js"]
