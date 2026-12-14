FROM node:20-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/server.js ./server.js
COPY public ./public
ENV NODE_ENV=production
CMD ["node","server.js"]
