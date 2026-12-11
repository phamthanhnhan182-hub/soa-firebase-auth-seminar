FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY src ./src
COPY scripts ./scripts
COPY public ./public
ENV DATA_FILE=/app/data/db.json
EXPOSE 3000
CMD ["node", "server.js"]
