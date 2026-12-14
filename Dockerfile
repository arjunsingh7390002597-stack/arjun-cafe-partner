FROM node:20-alpine
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/server.js ./
COPY public /app/public
EXPOSE 3000
CMD ["npm","start"]
